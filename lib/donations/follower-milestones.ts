import "server-only";
import { appUrl as getAppUrl } from "@/lib/app-url";
import { prisma } from "@/lib/prisma";

const KIND = "legacy_follower_email";
const PAGE_SIZE = 20;
const LEASE_MS = 5 * 60_000;

export async function notifyFollowersOfFunding(
  causeId: string,
  _amount: number,
) {
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { raised: true, goal: true },
  });
  const goal = Number(cause?.goal);
  if (!cause || !(goal > 0)) return;
  const thresholds = [50, 100].filter(
    (n) => Number(cause.raised) * 100 >= goal * n,
  );
  if (!thresholds.length) return;
  // The existing migration's historical claims stay processed. New events
  // remain pending until every recipient in the cursor has been handled.
  await prisma.$transaction(async (tx) => {
    const inserted = await tx.web_push_events.createManyAndReturn({
      data: thresholds.map((threshold) => ({
        key: `email:follower:${causeId}:${threshold}`,
        kind: KIND,
        target_id: causeId,
        payload: { threshold },
      })),
      skipDuplicates: true,
      select: { key: true, payload: true },
    });
    // A single gift jumping both milestones only queues the highest one.
    if (inserted.length === 2)
      await tx.web_push_events.updateMany({
        where: { key: `email:follower:${causeId}:50` },
        data: { processed_at: new Date(), payload: {} },
      });
  });
}

/** At-least-once SMTP delivery. A crash after send but before cursor commit can repeat one email. */
export async function processFollowerMilestoneEmails(now = new Date()) {
  const events = await prisma.web_push_events.findMany({
    where: { kind: KIND, processed_at: null, next_attempt_at: { lte: now } },
    orderBy: [{ next_attempt_at: "asc" }, { key: "asc" }],
    take: 3,
  });
  for (const event of events) {
    let cursor = event.cursor;
    let lease = new Date(Date.now() + LEASE_MS);
    const claim = await prisma.web_push_events.updateMany({
      where: {
        key: event.key,
        cursor,
        processed_at: null,
        next_attempt_at: { lte: now },
      },
      data: { next_attempt_at: lease },
    });
    if (!claim.count) continue;
    try {
      const threshold = (event.payload as { threshold?: number }).threshold;
      const cause = await prisma.cause.findUnique({
        where: { id: event.target_id },
        select: { title: true, deleted_at: true },
      });
      const followers =
        cause && !cause.deleted_at && (threshold === 50 || threshold === 100)
          ? await prisma.campaign_follows.findMany({
              where: {
                cause_id: event.target_id,
                ...(cursor ? { id: { gt: cursor } } : {}),
              },
              orderBy: { id: "asc" },
              take: PAGE_SIZE,
              select: { id: true, email: true },
            })
          : [];
      if (cause && (threshold === 50 || threshold === 100)) {
        const { sendMilestoneEmail } = await import("@/services/mail");
        for (const follower of followers) {
          // Extend and fence the lease before each SMTP operation.
          const extended = new Date(Date.now() + LEASE_MS);
          const renewed = await prisma.web_push_events.updateMany({
            where: {
              key: event.key,
              cursor,
              processed_at: null,
              next_attempt_at: lease,
            },
            data: { next_attempt_at: extended },
          });
          if (!renewed.count) throw new Error("Milestone lease lost");
          lease = extended;
          const result = await sendMilestoneEmail({
            to: follower.email,
            causeTitle: cause.title,
            causeUrl: `${getAppUrl()}/campaigns/${event.target_id}`,
            milestone: threshold,
          });
          if (!result.success) throw new Error("Milestone email failed");
          const advanced = await prisma.web_push_events.updateMany({
            where: {
              key: event.key,
              cursor,
              processed_at: null,
              next_attempt_at: lease,
            },
            data: { cursor: follower.id },
          });
          if (!advanced.count) throw new Error("Milestone lease lost");
          cursor = follower.id;
        }
      }
      await prisma.web_push_events.updateMany({
        where: {
          key: event.key,
          cursor,
          processed_at: null,
          next_attempt_at: lease,
        },
        data:
          followers.length === PAGE_SIZE
            ? { next_attempt_at: new Date() }
            : { processed_at: new Date(), payload: {} },
      });
    } catch {
      console.error(
        "[follower-milestones] Delivery failed; will retry",
        event.key,
      );
      await prisma.web_push_events.updateMany({
        where: {
          key: event.key,
          cursor,
          processed_at: null,
          next_attempt_at: lease,
        },
        data: { next_attempt_at: new Date(Date.now() + 60_000) },
      });
    }
  }
}
