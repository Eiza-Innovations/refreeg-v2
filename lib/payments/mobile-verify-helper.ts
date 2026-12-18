import { apiError, apiSuccess } from "@/lib/api/response";
import { decodeStoreReviewDemoReference } from "@/lib/auth/store-review-demo";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { loadVerifiedWishlistGift } from "@/lib/wishlist/mobile-wishlist-payment";
import Paystack from "@/services/paystack";
import type { VerifiedPaystackTx } from "@/types/payment-types";

export async function handleMobilePaymentVerification(
  reference: string | null,
) {
  if (!reference || typeof reference !== "string" || !reference.trim()) {
    return apiError("Missing payment reference", 400);
  }

  const trimmedReference = reference.trim();

  const demoPayload = decodeStoreReviewDemoReference(trimmedReference);
  if (demoPayload) {
    const cause = isUuid(demoPayload.causeId)
      ? await prisma.cause.findUnique({
          where: { id: demoPayload.causeId },
          select: { id: true, title: true, raised: true, goal: true },
        })
      : null;

    return apiSuccess({
      verified: true,
      reference: trimmedReference,
      isStoreReviewDemo: true,
      donation: {
        id: trimmedReference,
        amount: demoPayload.amount,
        tipAmount: demoPayload.tipAmount,
        donorName: demoPayload.isAnonymous
          ? "Anonymous"
          : demoPayload.donorName,
        message: demoPayload.message,
        isAnonymous: demoPayload.isAnonymous,
        createdAt: demoPayload.createdAt,
        causeId: demoPayload.causeId,
        causeTitle: cause?.title ?? "Demo Campaign",
        causeRaised: Number(cause?.raised || 0),
        causeGoal: Number(cause?.goal || 0),
      },
      wishlistGift: null,
    });
  }

  const full = (await Paystack.verifyTransactionFull(
    trimmedReference,
  )) as VerifiedPaystackTx | null;

  if (!full || full.status !== "success") {
    return apiSuccess({
      verified: false,
      message: "Transaction was not successful or could not be verified",
    });
  }

  const processResult = await processSuccessfulCharge(trimmedReference, full);
  if (!processResult.ok) {
    return apiError(
      "Payment verification succeeded but donation could not be recorded",
      422,
    );
  }

  const channel = typeof full.channel === "string" ? full.channel : null;
  const totalChargedKobo = Number(full.amount ?? 0);
  const totalChargedNaira =
    Number.isFinite(totalChargedKobo) && totalChargedKobo > 0
      ? totalChargedKobo / 100
      : null;

  let donation = null;
  let wishlistGift = null;

  if (processResult.reason === "wishlist_contribution_created") {
    wishlistGift = await loadVerifiedWishlistGift(trimmedReference);
  } else if (processResult.reason !== "card_setup_verified") {
    donation = await prisma.donation.findFirst({
      where: { paystack_reference: trimmedReference },
      include: {
        cause: {
          select: {
            id: true,
            title: true,
            raised: true,
            goal: true,
            category: true,
          },
        },
      },
    });
    if (!donation) {
      wishlistGift = await loadVerifiedWishlistGift(trimmedReference);
    }
  }

  const resolvedTotalCharged =
    totalChargedNaira ??
    (donation
      ? Number(donation.amount) + Number(donation.tip_amount || 0)
      : wishlistGift
        ? wishlistGift.amount
        : 0);

  return apiSuccess({
    verified: true,
    reference: trimmedReference,
    channel,
    totalCharged: resolvedTotalCharged,
    donation: donation
      ? {
          id: donation.id,
          amount: Number(donation.amount),
          tipAmount: Number(donation.tip_amount || 0),
          totalCharged: resolvedTotalCharged,
          channel,
          donorName: donation.is_anonymous ? "Anonymous" : donation.name,
          message: donation.message,
          isAnonymous: donation.is_anonymous,
          createdAt: donation.createdAt,
          causeId: donation.causeId,
          causeTitle: donation.cause?.title,
          causeRaised: Number(donation.cause?.raised || 0),
          causeGoal: Number(donation.cause?.goal || 0),
        }
      : null,
    wishlistGift,
  });
}
