"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAdminOrManager } from "@/lib/auth/admin-auth";
import { actionErrorMessage } from "@/lib/api/action-error";
import { countAudience } from "@/lib/email/audience";
import { EMAIL_ADMIN_PATH } from "@/lib/email/admin-path";
import { toPlainText } from "@/lib/email/announcement-content";
import {
  announcementBlocks,
  maxRecipients,
  overCapMessage,
} from "@/lib/email/announcement-mail";
import { processDueAnnouncements } from "@/lib/email/announcement-sender";
import {
  announcementSchema,
  type AnnouncementInput,
} from "@/lib/schemas/email-announcement.schema";
import {
  emailAudienceValues,
  type EmailAudience,
} from "@/lib/options/email-audience.options";
import { isUuid } from "@/lib/uuid";
import type {
  AnnouncementDetail,
  AnnouncementItem,
  AnnouncementStatus,
  AudienceReach,
} from "@/types/email-types";

const HISTORY_LIMIT = 50;
const UNKNOWN_ANNOUNCEMENT = {
  success: false,
  error: "Unknown announcement",
} as const;

export async function getAudienceReach(
  audience: string,
): Promise<
  { success: true; data: AudienceReach } | { success: false; error: string }
> {
  try {
    await requireAdminOrManager();
    if (!(emailAudienceValues as string[]).includes(audience)) {
      return { success: false, error: "Unknown audience" };
    }
    const count = await countAudience(audience as EmailAudience);
    return { success: true, data: { count, max: maxRecipients() } };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

/** Validates the form and checks the audience fits the per-send limit. */
async function parseAnnouncement(input: AnnouncementInput) {
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message } as const;
  }
  const recipientCount = await countAudience(parsed.data.audience);
  if (recipientCount > maxRecipients()) {
    return { error: overCapMessage(recipientCount) } as const;
  }
  const { audience, title, blocks, sendAt } = parsed.data;
  return {
    sendNow: !sendAt,
    data: {
      title,
      audience,
      blocks,
      message: toPlainText(blocks, {}),
      scheduled_at: sendAt ? new Date(sendAt) : new Date(),
      recipient_count: recipientCount,
    },
  } as const;
}

export async function createAnnouncement(input: AnnouncementInput) {
  try {
    const admin = await requireAdmin();
    const parsed = await parseAnnouncement(input);
    if ("error" in parsed) return { success: false, error: parsed.error };

    const announcement = await prisma.emailAnnouncement.create({
      data: { ...parsed.data, created_by: admin.id },
      select: { id: true },
    });
    await prisma.logs.create({
      data: {
        action: `email-announcement:${announcement.id}`,
        admin_id: admin.id,
      },
    });

    // Scheduled ones are picked up by the poller; "now" starts right away.
    if (parsed.sendNow) after(() => processDueAnnouncements());
    revalidatePath(EMAIL_ADMIN_PATH);
    return { success: true, data: { id: announcement.id } };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

const NOT_EDITABLE =
  "This announcement has already started sending or was cancelled";

/** Edits only while still scheduled; the conditional update loses safely to the poller. */
export async function updateAnnouncement(id: string, input: AnnouncementInput) {
  try {
    const admin = await requireAdmin();
    if (!isUuid(id)) return UNKNOWN_ANNOUNCEMENT;
    const parsed = await parseAnnouncement(input);
    if ("error" in parsed) return { success: false, error: parsed.error };

    const result = await prisma.emailAnnouncement.updateMany({
      where: { id, status: "scheduled" },
      data: parsed.data,
    });
    if (result.count !== 1) return { success: false, error: NOT_EDITABLE };
    await prisma.logs.create({
      data: { action: `email-announcement-edit:${id}`, admin_id: admin.id },
    });

    if (parsed.sendNow) after(() => processDueAnnouncements());
    revalidatePath(EMAIL_ADMIN_PATH);
    return { success: true, data: { id } };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function cancelAnnouncement(id: string) {
  try {
    const admin = await requireAdmin();
    if (!isUuid(id)) return UNKNOWN_ANNOUNCEMENT;
    const result = await prisma.emailAnnouncement.updateMany({
      where: { id, status: "scheduled" },
      data: { status: "cancelled", completed_at: new Date() },
    });
    if (result.count !== 1) return { success: false, error: NOT_EDITABLE };
    await prisma.logs.create({
      data: { action: `email-announcement-cancel:${id}`, admin_id: admin.id },
    });
    revalidatePath(EMAIL_ADMIN_PATH);
    return { success: true };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function getAnnouncement(
  id: string,
): Promise<
  | { success: true; data: AnnouncementDetail }
  | { success: false; error: string }
> {
  try {
    await requireAdminOrManager();
    if (!isUuid(id)) return UNKNOWN_ANNOUNCEMENT;
    const row = await prisma.emailAnnouncement.findUnique({
      where: { id },
      select: {
        id: true,
        audience: true,
        title: true,
        message: true,
        link_path: true,
        blocks: true,
        status: true,
        scheduled_at: true,
      },
    });
    if (!row) return { success: false, error: "Announcement not found" };
    return {
      success: true,
      data: {
        id: row.id,
        audience: row.audience,
        title: row.title,
        blocks: announcementBlocks(row),
        status: row.status as AnnouncementStatus,
        scheduledAt: row.scheduled_at.toISOString(),
      },
    };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function getAnnouncements(): Promise<
  | { success: true; data: AnnouncementItem[] }
  | { success: false; error: string }
> {
  try {
    await requireAdminOrManager();
    const rows = await prisma.emailAnnouncement.findMany({
      orderBy: { created_at: "desc" },
      take: HISTORY_LIMIT,
      select: {
        id: true,
        title: true,
        audience: true,
        status: true,
        scheduled_at: true,
        completed_at: true,
        recipient_count: true,
        sent_count: true,
        failed_count: true,
        failure_reason: true,
      },
    });
    return {
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        title: row.title,
        audience: row.audience,
        status: row.status as AnnouncementStatus,
        scheduledAt: row.scheduled_at.toISOString(),
        completedAt: row.completed_at?.toISOString() ?? null,
        recipientCount: row.recipient_count,
        sentCount: row.sent_count,
        failedCount: row.failed_count,
        failureReason: row.failure_reason,
      })),
    };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}
