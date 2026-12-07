import { appUrl as getAppUrl } from "@/lib/app-url";
import "server-only";
import { internalApiHeaders } from "@/lib/api/internal-api";
import { prisma } from "@/lib/prisma";

/** The 50% or 100% mark that this gift took the campaign past, if any. */
function crossedFollowerMilestone(before: number, after: number) {
  if (before < 50 && after >= 50 && after < 100) return 50;
  if (before < 100 && after >= 100) return 100;
  return null;
}

export async function notifyFollowersOfFunding(
  causeId: string,
  amount: number,
) {
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { title: true, raised: true, goal: true },
  });
  const goal = Number(cause?.goal);
  if (!cause || !(goal > 0)) return;

  const raised = Number(cause.raised);
  const milestone = crossedFollowerMilestone(
    ((raised - amount) / goal) * 100,
    (raised / goal) * 100,
  );
  if (!milestone) return;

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
