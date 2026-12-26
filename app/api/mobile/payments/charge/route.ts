import { settlesToWallet } from "@/lib/money-wallet/config";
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
  isLocalOnlyPaystackChannel,
  parseMobileTipAmount,
} from "@/lib/payments/fee-breakdown";
import {
  decodeStoreReviewDemoReference,
  encodeStoreReviewDemoReference,
  isStoreReviewDemoAccount,
} from "@/lib/auth/store-review-demo";

const MAX_DONATION_AMOUNT = 10_000_000;
const PENDING_CHARGE_TTL_MS = 15 * 60 * 1000;
const MAX_PENDING_CHARGE_OWNERS = 2_000;
const SUPPORTED_CHARGE_CHANNELS = new Set([
  "bank_transfer",
  "ussd",
  "card",
  "opay",
]);

const pendingChargeOwners = new Map<
  string,
  { userId: string | null; expiresAt: number }
>();

function trackPendingChargeOwner(reference: unknown, userId: string | null) {
  if (typeof reference !== "string" || !reference.trim()) return;
  const now = Date.now();
  if (pendingChargeOwners.size >= MAX_PENDING_CHARGE_OWNERS) {
    for (const [key, entry] of pendingChargeOwners.entries()) {
      if (now >= entry.expiresAt) pendingChargeOwners.delete(key);
    }
    if (pendingChargeOwners.size >= MAX_PENDING_CHARGE_OWNERS) {
      const oldestKey = pendingChargeOwners.keys().next().value;
      if (oldestKey) pendingChargeOwners.delete(oldestKey);
    }
  }
  pendingChargeOwners.set(reference.trim(), {
    userId,
    expiresAt: now + PENDING_CHARGE_TTL_MS,
  });
}

function validateSubmitAction(
  request: NextRequest,
  rawReference: unknown,
  authUser?: { id: string; email: string; fullName: string | null },
) {
  const trimmedRef = String(rawReference).trim();
  const submitLimited = enforceRateLimit(request, {
    namespace: "mobile_payments_submit",
    limit: 5,
    windowMs: 60_000,
    identifier: trimmedRef,
  });
  if (submitLimited) return { trimmedRef, errorResponse: submitLimited };

  const owner = pendingChargeOwners.get(trimmedRef);
  if (owner) {
    if (Date.now() >= owner.expiresAt) {
      pendingChargeOwners.delete(trimmedRef);
    } else if (owner.userId && authUser?.id !== owner.userId) {
      return {
        trimmedRef,
        errorResponse: apiError("Unauthorized for this payment reference", 403),
      };
    }
  }

  return { trimmedRef, errorResponse: null };
}

async function handleChallengeSubmit(
  request: NextRequest,
  authUser: { id: string; email: string; fullName: string | null } | undefined,
  label: string,
  value: unknown,
  rawReference: unknown,
  submitter: (val: string, ref: string) => Promise<unknown>,
) {
  if (!value || !rawReference) {
    return apiError(`Missing ${label} or payment reference`, 400);
  }
  const { trimmedRef, errorResponse } = validateSubmitAction(
    request,
    rawReference,
    authUser,
  );
  if (errorResponse) return errorResponse;

  if (
    isStoreReviewDemoAccount(authUser?.email) &&
    decodeStoreReviewDemoReference(trimmedRef)
  ) {
    return apiSuccess({
      status: "success",
      reference: trimmedRef,
      isStoreReviewDemo: true,
    });
  }

  try {
    const res = await submitter(String(value).trim(), trimmedRef);
    return apiSuccess(res);
  } catch (e: unknown) {
    const message =
      e instanceof Error ? e.message : `Failed to submit ${label}`;
    return apiError(message, 400);
  }
}

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(request: NextRequest) {
  try {
    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_payments_charge",
      limit: 30,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const parsedBody = await parseJsonObjectBody(request);
    if (!parsedBody.ok) return parsedBody.response;
    const data = parsedBody.data;

    let authUser:
      { id: string; email: string; fullName: string | null } | undefined;
    if (request.headers.get("authorization")) {
      const authResult = await authenticateMobileRequest(request);
      if (authResult.errorResponse) return authResult.errorResponse;
      authUser = authResult.user;
    }

    if (data.action === "submit_pin") {
      return handleChallengeSubmit(
        request,
        authUser,
        "PIN",
        data.pin,
        data.reference,
        (pin, ref) => Paystack.submitPin(pin, ref),
      );
    }

    if (data.action === "submit_otp") {
      return handleChallengeSubmit(
        request,
        authUser,
        "OTP",
        data.otp,
        data.reference,
        (otp, ref) => Paystack.submitOtp(otp, ref),
      );
    }

    if (data.action === "submit_phone") {
      return handleChallengeSubmit(
        request,
        authUser,
        "phone",
        data.phone,
        data.reference,
        (phone, ref) => Paystack.submitPhone(phone, ref),
      );
    }

    if (
      !data.amount ||
      !data.email ||
      typeof data.causeId !== "string" ||
      !data.causeId
    ) {
      return apiError("Missing required fields (amount, email, causeId)", 400);
    }

    const causeId = data.causeId;
    const isCardSetup = causeId === "card_setup";
    if (isCardSetup && !authUser) {
      return apiError("Authentication is required for card setup", 401);
    }

    const numAmount = Number(data.amount);
    const minAllowedAmount = isCardSetup ? 50 : 100;
    if (!Number.isFinite(numAmount) || numAmount < minAllowedAmount) {
      return apiError(`Minimum amount is ₦${minAllowedAmount}`, 400);
    }
    if (isCardSetup && numAmount !== 50) {
      return apiError(
        "Card setup verification charge must be exactly ₦50",
        400,
      );
    }
    if (!isCardSetup && numAmount > MAX_DONATION_AMOUNT) {
      return apiError(
        `Maximum donation amount is ₦${MAX_DONATION_AMOUNT.toLocaleString()}`,
        400,
      );
    }

    let causeSubAccountCode: string | null = null;

    if (!isCardSetup) {
      if (!isUuid(causeId)) {
        return apiError("Invalid causeId format", 400);
      }
      const cause = await prisma.cause.findUnique({
        where: { id: causeId },
        select: {
          status: true,
          paused: true,
          compliance_paused: true,
          user: { select: { subAccountCode: true, payoutCountry: true } },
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
      if (isForeignPayoutCountry(cause.user?.payoutCountry)) {
        return apiError(FOREIGN_PAYOUT_CHECKOUT_ERROR, 403);
      }
      causeSubAccountCode = cause.user?.subAccountCode?.trim() || null;
    }

    let tipAmount = 0;
    if (!isCardSetup) {
      const parsedTip = parseMobileTipAmount(data.tipAmount ?? data.tip_amount);
      if ("error" in parsedTip) {
        return apiError(parsedTip.error, 400);
      }
      tipAmount = parsedTip.value;
    }
    const channel =
      typeof data.channel === "string" && data.channel
        ? data.channel
        : "bank_transfer";
    if (!SUPPORTED_CHARGE_CHANNELS.has(channel)) {
      return apiError("Unsupported payment channel", 400);
    }
    const isInternational =
      !isLocalOnlyPaystackChannel(channel) && Boolean(data.isInternational);
    const breakdown = isCardSetup
      ? null
      : calculatePaymentBreakdown({
          amount: numAmount,
          provider: "paystack",
          tipAmount,
          isInternational,
        });
    const totalAmount = isCardSetup ? numAmount : breakdown!.totalCharge;
    const totalKobo = Math.round(totalAmount * 100);

    const normalizedEmail = String(data.email).trim().toLowerCase();
    const normalizedMessage =
      typeof data.message === "string" ? data.message : "";
    const providedDonorName =
      typeof data.donorName === "string" && data.donorName.trim()
        ? data.donorName.trim()
        : null;

    const effectiveDonorName: string = data.isAnonymous
      ? "Anonymous"
      : providedDonorName || authUser?.fullName || "Supporter";

    if (isStoreReviewDemoAccount(authUser?.email)) {
      const demoRef = encodeStoreReviewDemoReference({
        causeId,
        amount: numAmount,
        tipAmount,
        donorName: effectiveDonorName,
        message: normalizedMessage,
        isAnonymous: Boolean(data.isAnonymous),
      });

      if (isCardSetup || channel === "card") {
        return apiSuccess({
          status: "success",
          reference: demoRef,
          display_text: isCardSetup
            ? "Demo verification card authorized."
            : "Demo card charge completed.",
          totalAmount,
          isStoreReviewDemo: true,
        });
      }

      if (channel === "bank_transfer") {
        return apiSuccess({
          status: "send_address",
          reference: demoRef,
          display_text: `Please transfer ₦${totalAmount.toLocaleString()} to the demo account below.`,
          account_number: "9912345678",
          account_name: "RefreeG / Store Review Demo",
          bank_name: "Wema Bank",
          expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          totalAmount,
          isStoreReviewDemo: true,
        });
      }

      if (channel === "ussd") {
        const bankCode = data.ussdBank || "737";
        return apiSuccess({
          status: "send_ussd",
          reference: demoRef,
          display_text: `Dial *${bankCode}*000*1234# on your phone`,
          ussd_code: `*${bankCode}*000*1234#`,
          totalAmount,
          isStoreReviewDemo: true,
        });
      }

      if (channel === "opay") {
        return apiSuccess({
          status: "pay_offline",
          reference: demoRef,
          display_text:
            "Please authorize the payment prompt sent to your OPay app.",
          totalAmount,
          isStoreReviewDemo: true,
        });
      }

      return apiError("Unsupported payment channel", 400);
    }

    const metadata = {
      fee_policy: "independent-v1",
      is_international: isInternational,
      amount: numAmount,
      tip_amount: tipAmount,
      customer_name: effectiveDonorName,
      cause_id: data.causeId,
      email: normalizedEmail,
      message: data.message || "",
      is_anonymous: Boolean(data.isAnonymous),
      channel,
      ...(authUser ? { user_id: authUser.id } : {}),
      ...(isCardSetup ? { purpose: "card_setup" } : {}),
      ...(!isCardSetup && settlesToWallet(data.causeId)
        ? { settlement: "wallet" }
        : {}),
    };

    const chargePayload: Record<string, any> = {
      email: normalizedEmail,
      amount: totalKobo,
      metadata,
    };

    if (
      !isCardSetup &&
      causeSubAccountCode &&
      breakdown &&
      !settlesToWallet(data.causeId)
    ) {
      chargePayload.subaccount = causeSubAccountCode;
      chargePayload.bearer = "subaccount";
      chargePayload.transaction_charge = Math.round(
        breakdown.platformNetShare * 100,
      );
    }

    if (channel === "bank_transfer") {
      chargePayload.bank_transfer = {};
    } else if (channel === "ussd") {
      chargePayload.ussd = {
        type: data.ussdBank || "737",
      };
    } else if (channel === "card") {
      const cardInput =
        data.card && typeof data.card === "object" && !Array.isArray(data.card)
          ? (data.card as Record<string, unknown>)
          : null;
      if (
        !cardInput ||
        typeof cardInput.number !== "string" ||
        typeof cardInput.cvv !== "string" ||
        typeof cardInput.expiry_month !== "string" ||
        typeof cardInput.expiry_year !== "string" ||
        !cardInput.number.trim() ||
        !cardInput.cvv.trim() ||
        !cardInput.expiry_month.trim() ||
        !cardInput.expiry_year.trim()
      ) {
        return apiError(
          "Missing or invalid card details (number, cvv, expiry)",
          400,
        );
      }
      chargePayload.card = {
        number: cardInput.number.replace(/\s+/g, ""),
        cvv: cardInput.cvv.trim(),
        expiry_month: cardInput.expiry_month.trim(),
        expiry_year: cardInput.expiry_year.trim(),
      };
      if (typeof data.pin === "string" && data.pin.trim()) {
        chargePayload.pin = data.pin.trim();
      }
    } else if (channel === "opay") {
      chargePayload.mobile_money = {
        phone: data.phone || data.mobilePhone,
        provider: "opay",
      };
    }

    try {
      const chargeResponse = await Paystack.charge(chargePayload);
      trackPendingChargeOwner(chargeResponse.reference, authUser?.id ?? null);
      return apiSuccess({
        status: chargeResponse.status,
        reference: chargeResponse.reference,
        display_text: chargeResponse.display_text,
        account_number: chargeResponse.account_number,
        account_name: chargeResponse.account_name,
        bank_name:
          (typeof chargeResponse.bank === "object" &&
          chargeResponse.bank !== null
            ? chargeResponse.bank.name
            : chargeResponse.bank) || "Wema Bank",
        ussd_code: chargeResponse.ussd_code,
        expires_at: chargeResponse.expires_at,
        url: chargeResponse.url,
        totalAmount,
      });
    } catch (chargeErr: any) {
      console.warn("Paystack live charge call error:", chargeErr.message);

      if (process.env.NODE_ENV !== "production") {
        const mockRef = `ref_rg_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

        if (channel === "bank_transfer") {
          return apiSuccess({
            status: "send_address",
            reference: mockRef,
            display_text: `Please transfer ₦${totalAmount.toLocaleString()} to the dedicated account below.`,
            account_number:
              "99" + Math.floor(10000000 + Math.random() * 90000000),
            account_name: "RefreeG / Paystack Checkout",
            bank_name: "Wema Bank",
            expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            totalAmount,
            isMock: true,
          });
        }

        if (channel === "ussd") {
          const bankCode = data.ussdBank || "737";
          return apiSuccess({
            status: "send_ussd",
            reference: mockRef,
            display_text: `Dial *${bankCode}*000*${Math.floor(1000 + Math.random() * 9000)}# on your phone`,
            ussd_code: `*${bankCode}*000*${Math.floor(1000 + Math.random() * 9000)}#`,
            totalAmount,
            isMock: true,
          });
        }

        if (channel === "opay") {
          return apiSuccess({
            status: "pay_offline",
            reference: mockRef,
            display_text:
              "Please authorize the payment prompt sent to your OPay app.",
            totalAmount,
            isMock: true,
          });
        }

        if (channel === "card") {
          return apiSuccess({
            status: "send_otp",
            reference: mockRef,
            display_text: "An OTP was sent to your registered phone number.",
            totalAmount,
            isMock: true,
          });
        }
      }

      return apiError(chargeErr.message || "Failed to initiate payment", 400);
    }
  } catch (error: any) {
    console.error("Mobile API Charge Error:", error);
    return apiError("Internal server error", 500);
  }
}
