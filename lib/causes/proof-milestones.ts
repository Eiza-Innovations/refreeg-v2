import { prisma } from "@/lib/prisma";
import { PROOF_MILESTONES } from "@/lib/causes/proof-constants";

export const PROOF_GRACE_PERIOD_DAYS = 7;

export async function syncMilestoneRequirements(
  causeId: string,
): Promise<void> {
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: {
      id: true,
      userId: true,
      title: true,
      raised: true,
      goal: true,
      user: { select: { email: true, fullName: true } },
    },
  });
  if (!cause || !cause.goal || Number(cause.goal) <= 0) return;

  const percent = (Number(cause.raised) / Number(cause.goal)) * 100;
  const crossed = PROOF_MILESTONES.filter((m) => percent >= m);
  if (crossed.length === 0) return;

  const deadline = new Date(
    Date.now() + PROOF_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000,
  );

  const result = await prisma.campaign_proof_requirements.createMany({
    data: crossed.map((milestone) => ({
      cause_id: causeId,
      milestone,
      deadline,
    })),
    skipDuplicates: true,
  });

  if (result.count === 0) return;

  const { sendProofUpdateRequiredEmail } = await import("@/services/mail");
  try {
    await sendProofUpdateRequiredEmail({
      to: cause.user?.email ?? "",
      userName: cause.user?.fullName ?? "there",
      causeTitle: cause.title,
      causeUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com"}/campaigns/${causeId}`,
      milestones: crossed,
      deadline: deadline.toDateString(),
    });
  } catch (e) {
    console.error("Failed to send proof-update-required email:", e);
  }
}

/**
 * Every path that adds to `raised` calls this once the money is committed, so a
 * failed sync is logged rather than failing a donation that already happened.
 */
export async function syncMilestonesAfterFunding(causeId: string) {
  try {
    await syncMilestoneRequirements(causeId);
  } catch (error) {
    console.error("Error syncing proof milestones:", error);
  }
}

/**
 * Guard for donation entry points. Throws when a cause does not exist, was
 * soft-deleted, is not approved, or is paused for compliance.
 */
export async function assertCauseAcceptingDonations(
  causeId: string,
): Promise<void> {
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { compliance_paused: true, status: true, deleted_at: true },
  });
  if (!cause || cause.deleted_at) {
    throw new Error("Campaign not found.");
  }
  if (cause.status === "removed") {
    throw new Error("This campaign was removed after review.");
  }
  if (cause.status !== "approved") {
    throw new Error("This campaign is not currently accepting donations.");
  }
  if (cause.compliance_paused) {
    throw new Error(
      "This campaign is not currently accepting donations. The organizer needs to post a fund-use update.",
    );
  }
}
