import { appUrl as getAppUrl } from "@/lib/app-url";
import "server-only";
import { internalApiHeaders } from "@/lib/api/internal-api";
import { prisma } from "@/lib/prisma";

export async function notifyFollowersOfFunding(
  causeId: string,
  _amount: number,
) {
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { title: true, raised: true, goal: true },
  });
  const goal = Number(cause?.goal);
  if (!cause || !(goal > 0)) return;

  const raised = Number(cause.raised);
  const thresholds = [50, 100].filter((n) => raised * 100 >= goal * n);
  if (!thresholds.length) return;
  const claimed = await prisma.web_push_events.createManyAndReturn({
    data: thresholds.map((threshold) => ({
      key: `email:follower:${causeId}:${threshold}`,
      kind: "legacy_follower_email",
      target_id: causeId,
      payload: { threshold },
      processed_at: new Date(),
    })),
    skipDuplicates: true,
    select: { payload: true },
  });
  const milestone = Math.max(
    ...claimed.map((row) =>
      Number((row.payload as { threshold: number }).threshold),
    ),
  );
  if (!Number.isFinite(milestone)) return;

  const followers = await prisma.campaign_follows.findMany({
    where: { cause_id: causeId },
    select: { email: true },
  });
  if (!followers?.length) return;

  const appUrl = getAppUrl();
  // Not awaited: a slow mailer must not hold up the payment webhook.
  fetch(`${appUrl}/api/mail/follower-update`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...internalApiHeaders() },
    body: JSON.stringify({
      type: "milestone",
      data: {
        followers: followers.map((follower) => follower.email),
        causeTitle: cause.title,
        causeUrl: `${appUrl}/campaigns/${causeId}`,
        milestone,
      },
    }),
  }).catch((error) =>
    console.error("Error calling follower-update API:", error),
  );
}
