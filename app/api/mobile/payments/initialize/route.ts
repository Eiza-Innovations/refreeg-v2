import { NextRequest } from "next/server";
import {
  apiError,
  apiSuccess,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import {
  encodeStoreReviewDemoReference,
  isStoreReviewDemoAccount,
} from "@/lib/auth/store-review-demo";
import {
  calculatePaymentBreakdown,
  isLocalOnlyPaystackChannel,
} from "@/lib/payments/fee-breakdown";
import {
  loadPayableMobileCause,
  parseMobileInitializeInput,
  resolveMobilePaystackChannels,
} from "@/lib/payments/mobile-initialize-helpers";
import { savePaystackPaymentIntent } from "@/lib/payments/paystack-payment-intent";
import { WishlistGiftBlockedError } from "@/lib/wishlist/giving";
import {
  prepareMobileWishlistPayment,
  recordMobileWishlistIntent,
} from "@/lib/wishlist/mobile-wishlist-payment";
import Paystack from "@/services/paystack";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(request: NextRequest) {
  try {
    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_payments_initialize",
      limit: 20,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const authResult = request.headers.get("authorization")
      ? await authenticateMobileRequest(request)
      : null;
    if (authResult?.errorResponse) return authResult.errorResponse;
    const authUser = authResult?.user;

    const parsedBody = await parseJsonObjectBody(request);
    if (!parsedBody.ok) return parsedBody.response;
    const data = parsedBody.data;

    const parsedInput = parseMobileInitializeInput(data, Boolean(authUser));
    if (!parsedInput.ok) return parsedInput.response;
    const {
      causeId,
      wishlistItemId,
      amount: numAmount,
      tipAmount,
      email: normalizedEmail,
      callbackUrl,
    } = parsedInput;

    let causeSubaccount: string | null = null;
    if (causeId) {
      const causeResult = await loadPayableMobileCause(causeId);
      if (!causeResult.ok) return causeResult.response;
      causeSubaccount = causeResult.subAccountCode;
    }

    const isInternational =
      !isLocalOnlyPaystackChannel(data.channel) &&
      Boolean(data.isInternational);

    let wishlistPayment = null;
    if (wishlistItemId) {
      try {
        wishlistPayment = await prepareMobileWishlistPayment({
          wishlistItemId,
          amount: numAmount,
          isInternational,
        });
      } catch (wishlistError) {
        if (wishlistError instanceof WishlistGiftBlockedError) {
          return apiError(wishlistError.message, 422);
        }
        throw wishlistError;
      }
    }

    const { serviceFee, providerFee, totalCharge } = wishlistPayment
      ? wishlistPayment
      : calculatePaymentBreakdown({
          amount: numAmount,
          provider: "paystack",
          tipAmount,
          isInternational,
        });

    const normalizedMessage =
      typeof data.message === "string" ? data.message : "";
    const referrerCode =
      typeof data.referrer_code === "string" ? data.referrer_code : undefined;
    const providedName =
      [data.donorName, data.name, data.full_name].find(
        (v): v is string => typeof v === "string" && v.trim().length > 0,
      ) ?? null;
    const effectiveDonorName = data.isAnonymous
      ? "Anonymous"
      : providedName || authUser?.fullName || "Supporter";

    const breakdownPayload = {
      amount: numAmount,
      serviceFee,
      providerFee,
      tipAmount,
      total: totalCharge,
    };

    if (causeId && isStoreReviewDemoAccount(authUser?.email)) {
      const demoReference = encodeStoreReviewDemoReference({
        causeId,
        amount: numAmount,
        tipAmount,
        donorName: effectiveDonorName,
        message: normalizedMessage,
        isAnonymous: Boolean(data.isAnonymous),
      });
      const demoRedirectUrl = new URL(callbackUrl);
      demoRedirectUrl.searchParams.set("reference", demoReference);

      return apiSuccess({
        authorization_url: demoRedirectUrl.toString(),
        access_code: "store_review_demo_code",
        reference: demoReference,
        isStoreReviewDemo: true,
        breakdown: breakdownPayload,
      });
    }

    const subaccounts = wishlistPayment
      ? wishlistPayment.subaccounts
      : causeSubaccount
        ? [{ subaccount: causeSubaccount, share: numAmount * 100 }]
        : undefined;

    const transactionData = {
      amount: numAmount,
      email: normalizedEmail,
      ...(causeId ? { causeId } : {}),
      ...(wishlistItemId ? { wishlistItemId } : {}),
      ...(wishlistPayment?.wishlistCommission
        ? { commission: wishlistPayment.wishlistCommission }
        : {}),
      full_name: effectiveDonorName,
      serviceFee,
      providerFee,
      tipAmount,
      isInternational,
      callbackUrl,
      subaccounts,
      message: normalizedMessage,
      isAnonymous: Boolean(data.isAnonymous),
      id: authUser?.id,
      referrer_code: referrerCode,
      channels: resolveMobilePaystackChannels(data.channel),
    };

    const response = await Paystack.initializeTransaction(transactionData);
    if (wishlistPayment && wishlistItemId && authUser) {
      await recordMobileWishlistIntent({
        reference: response.reference,
        itemId: wishlistItemId,
        userId: authUser.id,
        amount: numAmount,
        name: effectiveDonorName,
        email: normalizedEmail,
        isAnonymous: Boolean(data.isAnonymous),
        message: normalizedMessage,
        prepared: wishlistPayment,
      });
    } else if (causeId) {
      await savePaystackPaymentIntent(response.reference, transactionData, {
        cause_id: causeId,
        user_id: authUser?.id,
      });
    }

    return apiSuccess({
      ...response,
      breakdown: breakdownPayload,
      ...(wishlistPayment
        ? {
            splits: wishlistPayment.quote.parts.map((part) => ({
              itemId: part.itemId,
              itemName: part.itemName,
              amount: part.gross / 100,
            })),
          }
        : {}),
    });
  } catch (error: unknown) {
    console.error("Mobile API Payment Initialization Error:", error);
    return apiError("Failed to initialize payment", 500);
  }
}
