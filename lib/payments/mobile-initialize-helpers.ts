import {
  FOREIGN_PAYOUT_CHECKOUT_ERROR,
  isForeignPayoutCountry,
} from "@/lib/payments/payout-country";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api/response";
import { parseMobileTipAmount } from "@/lib/payments/fee-breakdown";
import { prisma } from "@/lib/prisma";
import { WISHLIST_CONTRIBUTION_MIN } from "@/lib/schemas/wishlist.schema";
import { isUuid } from "@/lib/uuid";

const MIN_DONATION_AMOUNT = 100;
const MAX_DONATION_AMOUNT = 10_000_000;

const emailSchema = z.string().trim().email();

const CHANNEL_MAP: Record<string, string[]> = {
  card: ["card"],
  bank_transfer: ["bank_transfer"],
  ussd: ["ussd"],
  opay: ["bank"],
};

export function resolveMobilePaystackChannels(
  channel: unknown,
): string[] | undefined {
  if (typeof channel !== "string") return undefined;
  return CHANNEL_MAP[channel];
}

export function parseMobileCallbackUrl(
  rawCallbackUrl: unknown,
): { ok: true; url: string } | { ok: false; response: NextResponse } {
  const value =
    typeof rawCallbackUrl === "string" && rawCallbackUrl.trim()
      ? rawCallbackUrl.trim()
      : "refreeg://payment/verify";

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return {
      ok: false,
      response: apiError("Invalid callback_url format", 400),
    };
  }

  const allowedProtocols =
    process.env.NODE_ENV === "production"
      ? new Set(["refreeg:", "https:"])
      : new Set(["refreeg:", "https:", "http:"]);
  if (!allowedProtocols.has(parsed.protocol)) {
    return {
      ok: false,
      response: apiError("Unsupported callback_url protocol", 400),
    };
  }

  return { ok: true, url: parsed.toString() };
}

export function parseMobileInitializeInput(
  data: Record<string, unknown>,
  hasAuthUser: boolean,
):
  | {
      ok: true;
      causeId: string | null;
      wishlistItemId: string | null;
      amount: number;
      tipAmount: number;
      email: string;
      callbackUrl: string;
    }
  | { ok: false; response: NextResponse } {
  const causeId =
    typeof data.causeId === "string" && data.causeId.trim()
      ? data.causeId.trim()
      : null;
  const wishlistItemId =
    typeof data.wishlistItemId === "string" && data.wishlistItemId.trim()
      ? data.wishlistItemId.trim()
      : null;

  if (!data.amount || !data.email || (!causeId && !wishlistItemId)) {
    return {
      ok: false,
      response: apiError(
        "Missing required fields (amount, email, causeId or wishlistItemId)",
        400,
      ),
    };
  }
  if (causeId && wishlistItemId) {
    return {
      ok: false,
      response: apiError(
        "Provide either causeId or wishlistItemId, not both",
        400,
      ),
    };
  }
  if (causeId && !isUuid(causeId)) {
    return { ok: false, response: apiError("Invalid causeId format", 400) };
  }
  if (wishlistItemId) {
    if (!hasAuthUser) {
      return {
        ok: false,
        response: apiError("Sign in to give to a wishlist.", 401),
      };
    }
    if (!isUuid(wishlistItemId)) {
      return {
        ok: false,
        response: apiError("Invalid wishlistItemId format", 400),
      };
    }
  }

  const parsedEmail = emailSchema.safeParse(data.email);
  if (!parsedEmail.success) {
    return { ok: false, response: apiError("Invalid email address", 400) };
  }

  const rawAmount = Number(data.amount);
  const minAmount = wishlistItemId
    ? WISHLIST_CONTRIBUTION_MIN
    : MIN_DONATION_AMOUNT;
  if (!Number.isFinite(rawAmount) || rawAmount < minAmount) {
    return {
      ok: false,
      response: apiError(`Minimum donation amount is ₦${minAmount}`, 400),
    };
  }
  if (rawAmount > MAX_DONATION_AMOUNT) {
    return {
      ok: false,
      response: apiError(
        `Maximum donation amount is ₦${MAX_DONATION_AMOUNT.toLocaleString()}`,
        400,
      ),
    };
  }
  const amount = Math.round(rawAmount * 100) / 100;

  const parsedTip = wishlistItemId
    ? { value: 0 }
    : parseMobileTipAmount(data.tipAmount ?? data.tip_amount);
  if ("error" in parsedTip) {
    return { ok: false, response: apiError(parsedTip.error, 400) };
  }

  const callbackResult = parseMobileCallbackUrl(data.callback_url);
  if (!callbackResult.ok) return callbackResult;

  return {
    ok: true,
    causeId,
    wishlistItemId,
    amount,
    tipAmount: parsedTip.value,
    email: parsedEmail.data.toLowerCase(),
    callbackUrl: callbackResult.url,
  };
}

export async function loadPayableMobileCause(
  causeId: string,
): Promise<
  | { ok: true; subAccountCode: string | null }
  | { ok: false; response: NextResponse }
> {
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
    return { ok: false, response: apiError("Cause not found", 404) };
  }
  if (cause.compliance_paused) {
    return {
      ok: false,
      response: apiError(
        "This campaign is not currently accepting donations. The organizer needs to post a fund-use update.",
        403,
      ),
    };
  }
  if (cause.status !== "approved" || cause.paused) {
    return {
      ok: false,
      response: apiError(
        "This cause is not accepting donations currently",
        403,
      ),
    };
  }

  if (isForeignPayoutCountry(cause.user?.payoutCountry)) {
    return {
      ok: false,
      response: apiError(FOREIGN_PAYOUT_CHECKOUT_ERROR, 403),
    };
  }

  return { ok: true, subAccountCode: cause.user?.subAccountCode ?? null };
}
