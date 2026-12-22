import { recordWebEvent } from "@/lib/notifications/web-push-events";
import { prisma } from "@/lib/prisma";
import { countAudience, getRecipientBatch } from "@/lib/email/audience";
import { usedMergeTags } from "@/lib/email/announcement-content";
import { sendAnnouncementMail } from "@/lib/email/announcement-mail";
import {
  announcementAudience,
  announcementBlocks,
  maxRecipients,
  overCapMessage,
} from "@/lib/email/announcement-rows";
import { loadMergeTagValues } from "@/lib/email/merge-tag-data";
import type { AnnouncementContent } from "@/types/email-types";

const BATCH_SIZE = 100;
const CONCURRENCY = 5;
const MAX_PER_RUN = 5;
/** A `sending` row that has not moved for this long is treated as crashed. */
const STALE_MS = 10 * 60_000;

async function sendToBatch(
  recipients: Awaited<ReturnType<typeof getRecipientBatch>>,
  content: AnnouncementContent,
  tags: Set<string>,
) {
  const values = await loadMergeTagValues(recipients, tags);
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < recipients.length; i += CONCURRENCY) {
    const results = await Promise.all(
      recipients
        .slice(i, i + CONCURRENCY)
        .map((user) =>
          user.email
            ? sendAnnouncementMail(
                user.email,
                user.id,
                content,
                values.get(user.id) ?? {},
              )
            : { success: false },
        ),
    );
    for (const result of results) {
      if (result.success) sent++;
      else failed++;
    }
  }
  return { sent, failed };
}

const fail = (id: string, reason: string) =>
  prisma.emailAnnouncement.update({
    where: { id },
    data: {
      status: "failed",
      failure_reason: reason,
      completed_at: new Date(),
    },
  });

/** Sends one claimed announcement to completion, resuming from its cursor. */
export async function sendAnnouncement(id: string) {
  const announcement = await prisma.emailAnnouncement.findUnique({
    where: { id },
  });
  if (!announcement) return;

  const audience = announcementAudience(announcement);
  const content = {
    title: announcement.title,
    blocks: announcementBlocks(announcement),
  };
  const tags = usedMergeTags(content.title, content.blocks);

  try {
    // The audience can grow between scheduling and sending; check again.
    if (!announcement.last_user_id) {
      const count = await countAudience(audience);
      if (count > maxRecipients()) {
        await fail(id, overCapMessage(count));
        return;
      }
      await prisma.emailAnnouncement.update({
        where: { id },
        data: { recipient_count: count },
      });
    }

    let cursor = announcement.last_user_id;
    let sent = announcement.sent_count;
    let failed = announcement.failed_count;

    for (;;) {
      const recipients = await getRecipientBatch(audience, cursor, BATCH_SIZE);
      if (!recipients.length) break;

      const batch = await sendToBatch(recipients, content, tags);
      sent += batch.sent;
      failed += batch.failed;
      cursor = recipients[recipients.length - 1].id;
      await prisma.emailAnnouncement.update({
        where: { id },
        data: { sent_count: sent, failed_count: failed, last_user_id: cursor },
      });
    }

    if (sent === 0 && failed > 0) {
      await fail(id, "No email could be delivered; check the mail settings");
      return;
    }
    await prisma.$transaction(async (tx) => {
      await tx.emailAnnouncement.update({
        where: { id },
        data: { status: "sent", completed_at: new Date() },
      });
      await recordWebEvent(tx, `announcement:${id}`, "announcement", id);
    });
  } catch (error) {
    console.error(`[Announcement ${id}] Run failed:`, error);
    await fail(
      id,
      error instanceof Error ? error.message : "The send stopped unexpectedly",
    );
  }
}

/**
 * Picks up announcements that are due (or stuck mid-send) and sends them. Safe
 * to call from many places at once: a row is claimed with a conditional update,
 * so only one caller sends it.
 */
export async function processDueAnnouncements(now = new Date()) {
  const staleBefore = new Date(now.getTime() - STALE_MS);
  const due = await prisma.emailAnnouncement.findMany({
    where: {
      OR: [
        { status: "scheduled", scheduled_at: { lte: now } },
        { status: "sending", updated_at: { lt: staleBefore } },
      ],
    },
    orderBy: { scheduled_at: "asc" },
    take: MAX_PER_RUN,
    select: { id: true, status: true, updated_at: true },
  });

  let processed = 0;
  for (const row of due) {
    const claim = await prisma.emailAnnouncement.updateMany({
      where:
        row.status === "scheduled"
          ? { id: row.id, status: "scheduled" }
          : { id: row.id, status: "sending", updated_at: row.updated_at },
      data:
        row.status === "scheduled"
          ? { status: "sending", started_at: now }
          : { status: "sending" },
    });
    if (claim.count !== 1) continue;
    await sendAnnouncement(row.id);
    processed++;
  }
  return { processed };
}
