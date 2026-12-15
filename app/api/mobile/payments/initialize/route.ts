import { NextRequest } from "next/server";
import {
  apiSuccess,
  apiError,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import Paystack from "@/services/paystack";
import { savePaystackPaymentIntent } from "@/lib/payments/paystack-payment-intent";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import {
  calculatePaymentBreakdown,
  isLocalOnlyPaystackChannel,
  parseMobileTipAmount,
} from "@/lib/payments/fee-breakdown";
import {
  encodeStoreReviewDemoReference,
  isStoreReviewDemoAccount,
} from "@/lib/auth/store-review-demo";

const MIN_DONATION_AMOUNT = 100;
const MAX_DONATION_AMOUNT = 10_000_000;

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

    let authUser:
      { id: string; email: string; fullName: string | null } | undefined;
    if (request.headers.get("authorization")) {
      const authResult = await authenticateMobileRequest(request);
      if (authResult.errorResponse) return authResult.errorResponse;
      authUser = authResult.user;
    }

    const parsedBody = await parseJsonObjectBody(request);
    if (!parsedBody.ok) return parsedBody.response;
    const data = parsedBody.data;

    if (
      !data.amount ||
      !data.email ||
      typeof data.causeId !== "string" ||
      !data.causeId
    ) {
      return apiError("Missing required fields (amount, email, causeId)", 400);
    }

    const causeId = data.causeId;
    if (!isUuid(causeId)) {
      return apiError("Invalid causeId format", 400);
    }

    const numAmount = Number(data.amount);
    if (!Number.isFinite(numAmount) || numAmount < MIN_DONATION_AMOUNT) {
      return apiError(
        `Minimum donation amount is ₦${MIN_DONATION_AMOUNT}`,
        400,
      );
    }

    if (numAmount > MAX_DONATION_AMOUNT) {
      return apiError(
        `Maximum donation amount is ₦${MAX_DONATION_AMOUNT.toLocaleString()}`,
        400,
      );
    }

    const parsedTip = parseMobileTipAmount(data.tipAmount ?? data.tip_amount);
    if ("error" in parsedTip) {
      return apiError(parsedTip.error, 400);
    }
    const tipAmount = parsedTip.value;

    const cause = await prisma.cause.findUnique({
      where: { id: causeId },
      select: {
        status: true,
        paused: true,
        compliance_paused: true,
        user: {
          select: { subAccountCode: true },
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
      return apiError("This cause is not accepting donations currently", 403);
    }

    const rawCallbackUrl =
      typeof data.callback_url === "string" && data.callback_url.trim()
        ? data.callback_url.trim()
        : "refreeg://payment/verify";
    let parsedCallbackUrl: URL;
    try {
      parsedCallbackUrl = new URL(rawCallbackUrl);
    } catch {
      return apiError("Invalid callback_url format", 400);
    }
    const allowedProtocols =
      process.env.NODE_ENV === "production"
        ? new Set(["refreeg:", "https:"])
        : new Set(["refreeg:", "https:", "http:"]);
    if (!allowedProtocols.has(parsedCallbackUrl.protocol)) {
      return apiError("Unsupported callback_url protocol", 400);
    }
    const callbackUrl = parsedCallbackUrl.toString();
    const normalizedEmail = String(data.email).trim().toLowerCase();
    const isInternational =
      !isLocalOnlyPaystackChannel(data.channel) &&
      Boolean(data.isInternational);
    const breakdown = calculatePaymentBreakdown({
      amount: numAmount,
      provider: "paystack",
      tipAmount,
      isInternational,
    });
    const { serviceFee, providerFee, totalCharge } = breakdown;

    const normalizedMessage =
      typeof data.message === "string" ? data.message : "";
    const referrerCode =
      typeof data.referrer_code === "string" ? data.referrer_code : undefined;
    const providedName =
      [data.donorName, data.name, data.full_name].find(
        (v): v is string => typeof v === "string" && v.trim().length > 0,
      ) ?? null;

    const effectiveDonorName: string = data.isAnonymous
      ? "Anonymous"
      : providedName || authUser?.fullName || "Supporter";

    if (isStoreReviewDemoAccount(authUser?.email)) {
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
        breakdown: {
          amount: numAmount,
          serviceFee,
          providerFee,
          tipAmount,
          total: totalCharge,
        },
      });
    }

    const subaccounts = cause.user?.subAccountCode
      ? [{ subaccount: cause.user.subAccountCode, share: numAmount * 100 }]
      : undefined;

    let channels: string[] | undefined = undefined;
    if (data.channel === "card") {
      channels = ["card"];
    } else if (data.channel === "bank_transfer") {
      channels = ["bank_transfer"];
    } else if (data.channel === "ussd") {
      channels = ["ussd"];
    } else if (data.channel === "opay") {
      channels = ["bank"];
    }

    const transactionData = {
      amount: numAmount,
      email: normalizedEmail,
      causeId,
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
      channels,
    };
    const response = await Paystack.initializeTransaction(transactionData);
    await savePaystackPaymentIntent(response.reference, transactionData, {
      cause_id: causeId,
      user_id: authUser?.id,
    });

    return apiSuccess({
      ...response,
      breakdown: {
        amount: numAmount,
        serviceFee,
        providerFee,
        tipAmount,
        total: totalCharge,
      },
    });
  } catch (error: unknown) {
    console.error("Mobile API Payment Initialization Error:", error);
    return apiError("Failed to initialize payment", 500);
  }
}
