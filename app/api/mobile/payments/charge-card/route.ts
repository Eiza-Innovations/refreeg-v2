import crypto from "crypto";
import { NextRequest } from "next/server";
import {
  apiSuccess,
  apiError,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import {
  FOREIGN_PAYOUT_CHECKOUT_ERROR,
  isForeignPayoutCountry,
} from "@/lib/payments/payout-country";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import Paystack from "@/services/paystack";
import {
  calculatePaymentBreakdown,
  parseMobileTipAmount,
} from "@/lib/payments/fee-breakdown";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import {
  encodeStoreReviewDemoReference,
  isStoreReviewDemoAccount,
  STORE_REVIEW_DEMO_SAVED_CARD,
} from "@/lib/auth/store-review-demo";

const inflightCardCharges = new Set<string>();

function formatCardChargeDonation(donation: any) {
  if (!donation) return null;
  return {
    id: donation.id,
    amount: Number(donation.amount),
    donorName: donation.is_anonymous ? "Anonymous" : donation.name,
    causeTitle: donation.cause?.title,
    reference: donation.paystack_reference,
    createdAt: donation.createdAt,
  };
}

export async function OPTIONS() {
  return handleCorsPreflight();
}

/**
 * POST /api/mobile/payments/charge-card
 * Authorizes a recurring 1-click charge on a saved card via Paystack token.
 */
export async function POST(request: NextRequest) {
  try {
    const authResult = await authenticateMobileRequest(request);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }
    const user = authResult.user!;

    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_payments_charge_card",
      limit: 10,
      windowMs: 60_000,
      identifier: user.id,
    });
    if (rateLimited) return rateLimited;

    const parsedBody = await parseJsonObjectBody(request);
    if (!parsedBody.ok) return parsedBody.response;
    const body = parsedBody.data;
    const {
      cardId,
      causeId,
      amount,
      tipAmount = 0,
      message,
      isAnonymous,
      donorName,
      idempotencyKey,
    } = body;

    if (
      typeof cardId !== "string" ||
      typeof causeId !== "string" ||
      !cardId ||
      !causeId ||
      amount === undefined ||
      amount === null
    ) {
      return apiError("Missing required fields: cardId, causeId, amount", 400);
    }
    const normalizedMessage = typeof message === "string" ? message : "";
    const normalizedDonorName =
      typeof donorName === "string" ? donorName.trim() : "";

    const isDemoCard =
      isStoreReviewDemoAccount(user.email) &&
      cardId === STORE_REVIEW_DEMO_SAVED_CARD.id;

    if ((!isDemoCard && !isUuid(cardId)) || !isUuid(causeId)) {
      return apiError("Invalid cardId or causeId format", 400);
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100) {
      return apiError("Minimum donation amount is ₦100", 400);
    }

    if (numAmount > 10_000_000) {
      return apiError("Maximum donation amount is ₦10,000,000", 400);
    }

    const parsedTip = parseMobileTipAmount(tipAmount);
    if ("error" in parsedTip) {
      return apiError(parsedTip.error, 400);
    }
    const tip = parsedTip.value;

    const cause = await prisma.cause.findUnique({
      where: { id: causeId },
      select: {
        id: true,
        status: true,
        paused: true,
        compliance_paused: true,
        title: true,
        user: {
          select: {
            subAccountCode: true,
            payoutCountry: true,
          },
        },
      },
    });

    if (!cause) {
      return apiError("Cause not found", 404);
    }

    if (cause.compliance_paused) {
      return apiError(
        "This campaign is not currently accepting donations. The organizer needs to post a fund-use update.",
        403,
      );
    }

    if (cause.status !== "approved" || cause.paused) {
      return apiError("This cause cannot accept donations currently", 403);
    }

    if (isForeignPayoutCountry(cause.user?.payoutCountry)) {
      return apiError(FOREIGN_PAYOUT_CHECKOUT_ERROR, 403);
    }

    const isInternational = Boolean(body?.isInternational);
    const { serviceFee, providerFee, totalCharge, platformNetShare } =
      calculatePaymentBreakdown({
        amount: numAmount,
        provider: "paystack",
        tipAmount: tip,
        isInternational,
      });
    const totalFees = totalCharge - numAmount;

    const effectiveName = isAnonymous
      ? "Anonymous"
      : normalizedDonorName || user.fullName || "Supporter";

    if (isDemoCard) {
      const demoReference = encodeStoreReviewDemoReference({
        causeId,
        amount: numAmount,
        tipAmount: tip,
        donorName: effectiveName,
        message: normalizedMessage,
        isAnonymous: Boolean(isAnonymous),
      });

      return apiSuccess({
        status: "success",
        reference: demoReference,
        amount: numAmount,
        serviceFee,
        providerFee,
        tipAmount: tip,
        totalCharged: numAmount + totalFees,
        isStoreReviewDemo: true,
        donation: {
          id: demoReference,
          amount: numAmount,
          donorName: effectiveName,
          causeTitle: cause.title,
          reference: demoReference,
          createdAt: new Date().toISOString(),
        },
      });
    }

    const card = await prisma.user_saved_cards.findFirst({
      where: {
        id: cardId,
        user_id: user.id,
      },
    });

    if (!card) {
      return apiError("Saved card not found", 404);
    }

    const rawIdempotencyKey =
      (typeof idempotencyKey === "string" && idempotencyKey.trim()) ||
      request.headers.get("idempotency-key")?.trim() ||
      "";

    const reference = rawIdempotencyKey
      ? `mc_${user.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)}_${crypto
          .createHash("sha256")
          .update(
            `${user.id}:${causeId}:${cardId}:${numAmount}:${tip}:${rawIdempotencyKey}`,
          )
          .digest("hex")
          .slice(0, 20)}`
      : `mc_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;

    if (rawIdempotencyKey) {
      if (inflightCardCharges.has(reference)) {
        return apiError(
          "A charge with this idempotency key is already in progress",
          409,
        );
      }

      const existingDonation = await prisma.donation.findFirst({
        where: { paystack_reference: reference },
        include: {
          cause: {
            select: {
              id: true,
              title: true,
              raised: true,
              goal: true,
            },
          },
        },
      });

      if (existingDonation) {
        return apiSuccess({
          status: "success",
          reference,
          amount: numAmount,
          serviceFee,
          providerFee,
          tipAmount: tip,
          totalCharged: numAmount + totalFees,
          donation: formatCardChargeDonation(existingDonation),
        });
      }

      inflightCardCharges.add(reference);
    }

    const subaccount = cause.user?.subAccountCode || undefined;

    try {
      const chargeResult = await Paystack.chargeAuthorization({
        authorizationCode: card.authorization_code,
        email: card.email || user.email,
        amountNgn: numAmount,
        serviceFeeNgn: totalFees,
        transactionChargeNgn: platformNetShare,
        reference,
        causeId,
        subaccount,
        bearer: "subaccount",
        metadata: {
          fee_policy: "independent-v1",
          is_international: isInternational,
          cause_id: causeId,
          user_id: user.id,
          amount: numAmount,
          tip_amount: tip,
          customer_name: effectiveName,
          email: user.email,
          message: normalizedMessage,
          is_anonymous: Boolean(isAnonymous),
        },
      });

      if (chargeResult.status !== "success") {
        return apiError(
          chargeResult.gateway_response ||
            "Payment charge failed. Please try another card.",
          400,
        );
      }

      const processResult = await processSuccessfulCharge(reference);
      if (!processResult.ok) {
        return apiError(
          `Payment succeeded but could not be recorded: ${processResult.reason}`,
          422,
        );
      }

      const donation = await prisma.donation.findFirst({
        where: { paystack_reference: reference },
        include: {
          cause: {
            select: {
              id: true,
              title: true,
              raised: true,
              goal: true,
            },
          },
        },
      });

      return apiSuccess({
        status: "success",
        reference,
        amount: numAmount,
        serviceFee,
        providerFee,
        tipAmount: tip,
        totalCharged: numAmount + totalFees,
        donation: formatCardChargeDonation(donation),
      });
    } finally {
      if (rawIdempotencyKey) {
        inflightCardCharges.delete(reference);
      }
    }
  } catch (error: any) {
    console.error("Error charging saved card:", error);
    return apiError("Failed to process card payment", 500);
  }
}
