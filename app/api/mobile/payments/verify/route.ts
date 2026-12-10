import { NextRequest } from "next/server";
import {
  apiSuccess,
  apiError,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { invalidateMobileCachePrefix } from "@/lib/api/mobile-cache";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import Paystack from "@/services/paystack";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { decodeStoreReviewDemoReference } from "@/lib/auth/store-review-demo";
import type { VerifiedPaystackTx } from "@/types/payment-types";

export async function OPTIONS() {
  return handleCorsPreflight();
}

async function handleVerification(reference: string | null) {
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
  invalidateMobileCachePrefix("causes:");

  const channel = typeof full.channel === "string" ? full.channel : null;
  const totalChargedKobo = Number(full.amount ?? 0);
  const totalChargedNaira =
    Number.isFinite(totalChargedKobo) && totalChargedKobo > 0
      ? Math.round((totalChargedKobo / 100) * 100) / 100
      : null;

  const donation =
    processResult.reason === "card_setup_verified"
      ? null
      : await prisma.donation.findFirst({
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

  return apiSuccess({
    verified: true,
    reference: trimmedReference,
    channel,
    totalCharged:
      totalChargedNaira ??
      (donation
        ? Number(donation.amount) + Number(donation.tip_amount || 0)
        : 0),
    donation: donation
      ? {
          id: donation.id,
          amount: Number(donation.amount),
          tipAmount: Number(donation.tip_amount || 0),
          totalCharged:
            totalChargedNaira ??
            Number(donation.amount) + Number(donation.tip_amount || 0),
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
  });
}

export async function GET(request: NextRequest) {
  try {
    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_payments_verify",
      limit: 40,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const { searchParams } = new URL(request.url);
    const reference = searchParams.get("reference");
    return await handleVerification(reference);
  } catch (error: unknown) {
    console.error("Mobile API Payment Verification Error (GET):", error);
    return apiError("Failed to verify payment", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_payments_verify",
      limit: 40,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const parsed = await parseJsonObjectBody(request);
    if ("response" in parsed) return parsed.response;
    const reference =
      typeof parsed.data.reference === "string" ? parsed.data.reference : null;
    return await handleVerification(reference);
  } catch (error: unknown) {
    console.error("Mobile API Payment Verification Error (POST):", error);
    return apiError("Failed to verify payment", 500);
  }
}
