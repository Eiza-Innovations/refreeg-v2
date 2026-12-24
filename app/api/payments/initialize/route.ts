import {
  FOREIGN_PAYOUT_CHECKOUT_ERROR,
  isForeignPayoutCountry,
} from "@/lib/payments/payout-country";
import { NextRequest, NextResponse } from "next/server";
import { initializeTransaction } from "@/services/payment-provider";
import type { PaymentProviderType, TransactionData } from "@/types";
import { assertCauseAcceptingDonations } from "@/lib/causes/proof-milestones";
import { assertWishlistAcceptingGifts } from "@/lib/wishlist/giving";
import { wishlistContributionSchema } from "@/lib/schemas/wishlist.schema";
import { createWishlistPaymentIntentCore } from "@/lib/wishlist/wishlist-payment-intent";
import type {
  WishlistGiftQuote,
  WishlistOwnerSnapshot,
} from "@/types/wishlist-types";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";
import {
  isAllowedPlan,
  loadOwnerUser,
  normalizeCallbackUrl,
  resolvePayoutSubaccount,
} from "@/lib/payments/initialize-helpers";
import { savePaystackPaymentIntent } from "@/lib/payments/paystack-payment-intent";
import { selectPaymentProvider } from "@/lib/payments/select-provider";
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
    // Always bind attribution to the authenticated session (or omit for guests).
    data.id = sessionUser?.id;

    const numAmount = Number(data.amount);
    if (!Number.isFinite(numAmount) || numAmount < MIN_DONATION_AMOUNT) {
      return NextResponse.json(
        { error: `Minimum donation amount is ₦${MIN_DONATION_AMOUNT}` },
        { status: 400 },
      );
    }

    if (hasWishlistItemId) {
      if (data.plan) {
        return NextResponse.json(
          { error: "Wishlist gifts are one-time payments." },
          { status: 400 },
        );
      }
      const gift = wishlistContributionSchema.safeParse({
        amount: numAmount,
        name: data.full_name ?? "",
        email: sessionUser?.email || data.email,
        message: data.message ?? "",
        isAnonymous: data.isAnonymous ?? false,
      });
      if (!gift.success) {
        return NextResponse.json(
          { error: gift.error.issues[0].message },
          { status: 400 },
        );
      }
      data.full_name = gift.data.isAnonymous ? "" : gift.data.name;
      data.email = gift.data.email;
      data.message = gift.data.message ?? "";
      data.isAnonymous = gift.data.isAnonymous;
      delete data.causeId;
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
          sessionUser?.id ?? null,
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
    // directly at settlement. Under the deduction model the commission is the
    // 5% carved out of what the creator raises, so the giver's total charge is
    // NOT affected — it is carved out of the gross gift, not added on top.
    // Campaigns leave commission unset (0) and are byte-for-byte unchanged.
    const wishlistCommission = wishlistQuote?.commissionTotal || undefined;
    data.commission = wishlistCommission;

    const ownerUser = await loadOwnerUser(data.causeId, wishlistOwner);
    const payoutAbroad = isForeignPayoutCountry(ownerUser?.payoutCountry);
    const selection = selectPaymentProvider({
      ownerPayoutAbroad: payoutAbroad,
      isInternational: data.isInternational,
      currency: data.currency,
      isRecurringPledge: Boolean(data.plan),
      paystackAvailable: isPaystackAvailable(),
      flutterwaveConfigured: isFlutterwaveConfigured(),
      ownerSubaccounts: ownerUser
        ? {
            hasPaystackSubaccount: Boolean(ownerUser.subAccountCode),
            hasFlutterwaveSubaccount: Boolean(
              ownerUser.flutterwaveSubAccountId,
            ),
            canProvisionFlutterwave: Boolean(
              ownerUser.accountNumber && ownerUser.bankName,
            ),
          }
        : undefined,
    });

    const candidates = [
      selection.primaryProvider,
      selection.fallbackProvider,
    ].filter((p): p is PaymentProviderType => p !== null);

    if (candidates.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: payoutAbroad
            ? FOREIGN_PAYOUT_CHECKOUT_ERROR
            : "No payment provider is available right now.",
          code: "provider_unavailable",
          fallbackAvailable: false,
        },
        { status: 503 },
      );
    }

    let response;
    let activeProvider: PaymentProviderType | null = null;
    let activeBreakdown: ReturnType<typeof calculatePaymentBreakdown> | null =
      null;
    let lastFailedProvider: PaymentProviderType | null = null;

    for (const candidate of candidates) {
      const breakdown = calculatePaymentBreakdown({
        amount: numAmount,
        provider: candidate,
        tipAmount: parsedTip,
        isInternational: data.isInternational,
        commission: wishlistCommission,
      });
      const subaccounts = await resolvePayoutSubaccount({
        provider: candidate,
        amountNaira: numAmount,
        causeId: data.causeId,
        wishlistOwner,
        ownerUser,
      });

      const attemptData: TransactionData = {
        ...data,
        paymentProvider: candidate,
        serviceFee: breakdown.serviceFee,
        providerFee: breakdown.providerFee,
        subaccounts,
      };

      try {
        response = await initializeTransaction(attemptData, candidate);
        activeProvider = candidate;
        activeBreakdown = breakdown;
        if (candidate === "paystack") {
          recordPaystackSuccess();
        }
        break;
      } catch (providerError: unknown) {
        lastFailedProvider = candidate;
        if (candidate === "paystack") {
          recordPaystackFailure();
          console.error("Paystack initialization failed:", providerError);
        } else {
          console.error("Flutterwave initialization failed:", providerError);
        }
      }
    }

    if (!response || !activeProvider || !activeBreakdown) {
      if (lastFailedProvider === "paystack" && candidates.length === 1) {
        return PAYSTACK_UNAVAILABLE_RESPONSE(false);
      }
      return NextResponse.json(
        { success: false, error: "Failed to initialize payment" },
        { status: 502 },
      );
    }

    if (activeProvider === "paystack" && !data.wishlistItemId) {
      await savePaystackPaymentIntent(response.reference, data, {
        cause_id: data.causeId!,
        user_id: data.id,
      });
    }

    if (data.wishlistItemId) {
      const donorEmail = data.email;
      const recordedProvider = activeProvider;
      const quoteSnapshot = wishlistQuote
        ? {
            wishlistId: wishlistQuote.wishlistId,
            ownerUserId: wishlistOwner?.id ?? "",
            creatorNet: wishlistQuote.netTotal,
            commission: wishlistQuote.commissionTotal,
            serviceFee: activeBreakdown.serviceFee,
            quotedProcessorFee: activeBreakdown.providerFee,
            totalCharged: activeBreakdown.totalCharge,
            pricingVersion: wishlistQuote.pricingVersion ?? 1,
            destinationSnapshot:
              recordedProvider === "paystack"
                ? (wishlistOwner?.subAccountCode ?? null)
                : (wishlistOwner?.flutterwaveSubAccountId ??
                  wishlistOwner?.subAccountCode ??
                  null),
          }
        : undefined;
      // Never expose checkout until the guest's attribution and quote are durable.
      try {
        await createWishlistPaymentIntentCore(
          response.reference,
          {
            itemId: data.wishlistItemId!,
            userId: data.id || null,
            amount: numAmount,
            name: data.full_name || "",
            email: donorEmail,
            isAnonymous: Boolean(data.isAnonymous),
            message: data.message || "",
            paymentProvider: recordedProvider,
            ...(quoteSnapshot ? { quote: quoteSnapshot } : {}),
          },
          { throwOnError: true },
        );
      } catch (intentError) {
        console.error("Wishlist payment intent not recorded:", intentError);
        return NextResponse.json(
          {
            success: false,
            error: "Could not prepare your gift. Please try again.",
            code: "intent_unavailable",
            fallbackAvailable: false,
          },
          { status: 503 },
        );
      }
    }

    return NextResponse.json({
      success: true,
      provider: activeProvider,
      data: response,
    });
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
