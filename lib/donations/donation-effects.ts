import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { DISCOVER_CACHE_TAG } from "@/lib/causes/discover-constants";
import { invalidateMobileCachePrefix } from "@/lib/api/mobile-cache";
import { createCommentFromDonation } from "@/lib/comments/donation-comment";
import { notifyFollowersOfFunding } from "@/lib/donations/follower-milestones";
import { mapDonation } from "@/lib/donations/map-donation";
import { sendCauseDonationEmails } from "@/lib/payments/cause-donation-emails";
import { prisma } from "@/lib/prisma";
import { recordEventCore as recordEvent } from "@/lib/rewards/reward-core";
import type { CreatedDonation } from "@/types/donation-record-types";

/** The money is already recorded, so a failing extra is logged and skipped. */
async function attempt(label: string, task: () => Promise<unknown>) {
  try {
    await task();
  } catch (error) {
    console.error(`${label}:`, error);
  }
}

export async function runDonationEffects(created: CreatedDonation) {
  const { donation, causeId, userId, amount, donorEmail, referrerCode } =
    created;

  if (referrerCode) {
    await attempt("Failed to record donor referral attribution", async () => {
      const { recordDonorReferralAttribution } =
        await import("@/actions/users/referral-attribution");
      await recordDonorReferralAttribution({
        donationId: donation.id,
        causeId,
        referralCode: referrerCode,
        donorEmail,
        donorUserId: userId,
      });
    });
  }

  if (userId) {
    await attempt("Error recording donation event", () =>
      recordEvent({
        type: "donation",
        userId,
        amount,
        metadata: {
          cause_id: causeId,
          donation_id: donation.id,
          is_anonymous: created.isAnonymous,
        },
      }),
    );
  }

  await attempt("Error emitting fiat donation SSE", async () => {
    const { eventBus } = await import("@/lib/event-bus");
    eventBus.emit("donation", {
      type: "donation",
      data: mapDonation(donation),
      timestamp: new Date().toISOString(),
    });
  });

  if (donorEmail) {
    await attempt("Error fulfilling pledge", () =>
      prisma.pledges.updateMany({
        where: { cause_id: causeId, email: donorEmail, status: "pending" },
        data: { status: "fulfilled" },
      }),
    );
  }

  if (created.donorMessage?.trim()) {
    await attempt("Error creating donor comment", () =>
      createCommentFromDonation({
        donationId: donation.id,
        causeId,
        userId,
        donorName: created.donorName,
        message: created.donorMessage,
        isAnonymous: created.isAnonymous,
        createdAt: donation.createdAt ?? undefined,
      }),
    );
  }

  await attempt("Error in milestone detection", () =>
    notifyFollowersOfFunding(causeId, amount),
  );

  revalidatePath(`/campaigns/${causeId}`);
  revalidatePath("/causes");
  revalidatePath("/");
  revalidateTag(DISCOVER_CACHE_TAG);
  invalidateMobileCachePrefix("causes:");
  if (userId) revalidatePath("/dashboard/donations");

  await attempt("Error sending donation emails", () =>
    sendCauseDonationEmails(
      {
        causeId,
        amount,
        donorName: created.donorName,
        donorEmail,
        donorMessage: created.donorMessage,
        reference: created.reference,
        isAnonymous: created.isAnonymous,
      },
      false,
    ),
  );
}
