import { NextRequest, NextResponse } from "next/server";
import { initializeTransaction } from "@/services/payment-provider";
import type { TransactionData } from "@/types";
import { assertCauseAcceptingDonations } from "@/lib/causes/proof-milestones";
import { assertWishlistAcceptingGifts } from "@/lib/wishlist/giving";
import type {
  WishlistGiftQuote,
  WishlistOwnerSnapshot,
} from "@/types/wishlist-types";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";
import {
  isAllowedPlan,
  normalizeCallbackUrl,
  resolvePayoutSubaccount,
} from "@/lib/payments/initialize-helpers";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { parseJsonObjectBody } from "@/lib/api/response";
import {
  isFlutterwaveConfigured,
  isPaystackAvailable,
  recordPaystackFailure,
  recordPaystackSuccess,
} from "@/lib/payments/paystack-availability";

const MIN_DONATION_AMOUNT = 100;

const PAYSTACK_UNAVAILABLE_RESPONSE = (fallbackAvailable: boolean) =>
  NextResponse.json(
    {
      success: false,
      error:
        "Paystack is unavailable right now. You can finish this payment with Flutterwave.",
      code: "provider_unavailable",
      fallbackAvailable,
    },
    { status: 503 },
  );

export async function POST(request: NextRequest) {
  try {
    const rateLimited = enforceRateLimit(request, {
      namespace: "payments-initialize",
      limit: 20,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const parsedBody = await parseJsonObjectBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const data = { ...parsedBody.data } as unknown as TransactionData;

    // Never trust client-supplied payout subaccounts, channels, pledge hooks, or override flags.
    data.subaccounts = [];
    delete data.channels;
    const sanitized = data as unknown as Record<string, unknown>;
    delete sanitized._flutterwaveSubAccountId;
    delete sanitized.pledgeFlow;
    delete sanitized.pledgeId;
    delete sanitized.pledgeFutureAmount;
    delete sanitized.reminderDate;

    const normalizedCallback = normalizeCallbackUrl(data.callbackUrl);
    if (normalizedCallback === null) {
      return NextResponse.json(
        { error: "Invalid callbackUrl" },
        { status: 400 },
      );
    }
    data.callbackUrl = normalizedCallback;

    if (!isAllowedPlan(data.plan)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    const provider =
      data.paymentProvider === "flutterwave" ? "flutterwave" : "paystack";
    data.paymentProvider = provider;

    if (provider === "paystack" && !isPaystackAvailable()) {
      return PAYSTACK_UNAVAILABLE_RESPONSE(isFlutterwaveConfigured());
    }
    if (provider === "flutterwave" && !isFlutterwaveConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error: "Flutterwave is not available right now.",
          code: "provider_not_configured",
        },
        { status: 503 },
      );
    }

    const hasCauseId =
      typeof data.causeId === "string" && data.causeId.trim().length > 0;
    const hasWishlistItemId =
      typeof data.wishlistItemId === "string" &&
      data.wishlistItemId.trim().length > 0;

    if (
      !data.amount ||
      !data.email ||
      typeof data.email !== "string" ||
      (!hasCauseId && !hasWishlistItemId)
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }
    if (hasCauseId && hasWishlistItemId) {
      return NextResponse.json(
        { error: "Ambiguous payment target" },
        { status: 400 },
      );
    }

    const { getSessionUser } = await import("@/lib/auth/session-user");
    const sessionUser = await getSessionUser();
    if (data.wishlistItemId && !sessionUser) {
      return NextResponse.json(
        {
          success: false,
          error: "Sign in to give to a wishlist.",
          code: "auth_required",
        },
        { status: 401 },
      );
    }

    // Always bind attribution to the authenticated session (or omit for guests).
    data.id = sessionUser?.id;

    const numAmount = Number(data.amount);
    if (!Number.isFinite(numAmount) || numAmount < MIN_DONATION_AMOUNT) {
      return NextResponse.json(
        { error: `Minimum donation amount is ₦${MIN_DONATION_AMOUNT}` },
        { status: 400 },
      );
    }

    const parsedTip = data.wishlistItemId ? 0 : Number(data.tipAmount ?? 0);
    if (!Number.isFinite(parsedTip) || parsedTip < 0) {
      return NextResponse.json(
        { error: "Invalid tip amount" },
        { status: 400 },
      );
    }
    data.amount = numAmount;
    data.tipAmount = parsedTip;

    let wishlistOwner: WishlistOwnerSnapshot | null = null;
    let wishlistQuote: WishlistGiftQuote | null = null;
    if (hasWishlistItemId) {
      try {
        const snapshot = await assertWishlistAcceptingGifts(
          data.wishlistItemId!,
          numAmount,
        );
        wishlistOwner = snapshot.owner;
        wishlistQuote = snapshot.quote;
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : "Invalid wishlist";
        return NextResponse.json({ error: message }, { status: 400 });
      }
    } else {
      try {
        await assertCauseAcceptingDonations(data.causeId!);
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : "Forbidden";
        return NextResponse.json({ error: message }, { status: 403 });
      }
    }

    const cookieRef = request.cookies?.get("ref_v1")?.value;
    if (!data.referrer_code && cookieRef) {
      data.referrer_code = cookieRef;
    }

    data.isInternational = Boolean(data.isInternational);
    // Wishlist commission: fold the quoted commission into RefreeG's provider
    // split share so the creator subaccount receives (gross - commission) = net
    // directly at settlement. Campaigns leave commission unset (0) and are
    // byte-for-byte unchanged. The giver's total charge is NOT affected —
    // commission is carved out of the gross gift, not added on top.
    const wishlistCommission = wishlistQuote?.commissionTotal || undefined;
    data.commission = wishlistCommission;
    const breakdown = calculatePaymentBreakdown({
      amount: numAmount,
      provider,
      tipAmount: parsedTip,
      isInternational: data.isInternational,
      commission: wishlistCommission,
    });
    data.serviceFee = breakdown.serviceFee;
    data.providerFee = breakdown.providerFee;
    data.subaccounts = await resolvePayoutSubaccount({
      provider,
      amountNaira: numAmount,
      causeId: data.causeId,
      wishlistOwner,
    });

    let response;
    try {
      response = await initializeTransaction(data, provider);
    } catch (providerError: unknown) {
      if (provider === "paystack") {
        recordPaystackFailure();
        console.error("Paystack initialization failed:", providerError);
        return PAYSTACK_UNAVAILABLE_RESPONSE(isFlutterwaveConfigured());
      }
      console.error("Flutterwave initialization failed:", providerError);
      return NextResponse.json(
        { success: false, error: "Failed to initialize payment" },
        { status: 502 },
      );
    }

    if (provider === "paystack") {
      recordPaystackSuccess();
    }

    if (data.wishlistItemId) {
      const donorEmail = data.email;
      const quoteSnapshot = wishlistQuote
        ? {
            wishlistId: wishlistQuote.wishlistId,
            ownerUserId: wishlistOwner?.id ?? "",
            creatorNet: wishlistQuote.netTotal,
            commission: wishlistQuote.commissionTotal,
            serviceFee: breakdown.serviceFee,
            quotedProcessorFee: breakdown.providerFee,
            totalCharged: breakdown.totalCharge,
            pricingVersion: wishlistQuote.parts.some((p) => p.commission > 0)
              ? 2
              : 1,
            destinationSnapshot:
              provider === "paystack"
                ? (wishlistOwner?.subAccountCode ?? null)
                : (wishlistOwner?.flutterwaveSubAccountId ??
                  wishlistOwner?.subAccountCode ??
                  null),
          }
        : undefined;
      import("@/actions/wishlists/wishlist-actions")
        .then(({ createWishlistPaymentIntent }) =>
          createWishlistPaymentIntent(response.reference, {
            itemId: data.wishlistItemId!,
            userId: data.id || null,
            amount: numAmount,
            name: data.full_name || "",
            email: donorEmail,
            isAnonymous: Boolean(data.isAnonymous),
            message: data.message || "",
            paymentProvider: provider,
            ...(quoteSnapshot ? { quote: quoteSnapshot } : {}),
          }),
        )
        .catch((intentError) => {
          console.error("Wishlist payment intent not recorded:", intentError);
        });
    }

    return NextResponse.json({ success: true, data: response });
  } catch (error: unknown) {
    console.error("Payment initialization error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to initialize payment";
    return NextResponse.json(
      { error: message, success: false },
      { status: 500 },
    );
  }
}
