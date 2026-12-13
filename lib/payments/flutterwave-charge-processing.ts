import crypto from "crypto";
import Flutterwave from "@/services/flutterwave";
import { revalidateLiveAnnouncements } from "@/lib/causes/live-announcements";
import {
  calculateLegacyCheckoutTotals,
  grossUpLegacyFlutterwaveFee,
} from "@/lib/payments/legacy-fees";
import {
  calculatePaymentBreakdown,
  parseBooleanMeta,
  rawServiceFee,
} from "@/lib/payments/fee-breakdown";
import { clearDonorDetails } from "@/lib/payments/payment-intents";
import { flagUnrecordedPayment } from "@/lib/payments/unrecorded-payments";
import type {
  FlutterwaveChargeInput,
  FlutterwaveChargeResult,
  FlutterwaveVerifiedTransaction,
} from "@/types/payment-types";

/**
 * Constant-time comparison of the Flutterwave `verif-hash` header against
 * `FLUTTERWAVE_WEBHOOK_HASH` by hashing both values to fixed-length digests.
 */
export function verifyFlutterwaveWebhookHash(
  received: string | null,
  expected: string | undefined,
): boolean {
  if (!received || !expected) {
    return false;
  }

  const receivedDigest = crypto.createHash("sha256").update(received).digest();
  const expectedDigest = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(receivedDigest, expectedDigest);
}

/**
 * Verify a Flutterwave transaction via its numeric ID when available, or
 * fall back to `tx_ref`.
 */
export async function verifyFlutterwaveTransaction(
  txRef: string,
  transactionId?: string | number | null,
): Promise<FlutterwaveVerifiedTransaction | null> {
  if (transactionId !== undefined && transactionId !== null) {
    const cleanId = String(transactionId).trim();

    if (cleanId.length > 0) {
      if (!/^\d+$/.test(cleanId)) {
        throw new Error("Invalid Flutterwave transaction ID");
      }

      return (await Flutterwave.verifyTransactionFull(
        cleanId,
      )) as FlutterwaveVerifiedTransaction | null;
    }
  }

  return (await Flutterwave.verifyByReferenceFull(
    txRef,
  )) as FlutterwaveVerifiedTransaction | null;
}

function hasExpectedFlutterwaveTotal(
  chargedAmount: number,
  baseAmount: number,
  tipAmount: number,
  meta: Record<string, unknown>,
): { ok: boolean; expectedTotal: number } {
  const isInternational = parseBooleanMeta(meta.is_international);
  // Transactions without `fee_bearer` were initialized before customer-borne fees existed.
  const customerBorne = meta.fee_bearer === "customer";
  const expectedTotal = calculatePaymentBreakdown({
    amount: baseAmount,
    provider: "flutterwave",
    tipAmount,
    isInternational,
    flutterwaveFeeBearer: customerBorne ? "customer" : "merchant",
  }).totalCharge;

  // Accept in-flight local independent-v1 bank transfers initialized at 1.4% prior to 2.15% rollout.
  const priorLocalTarget = baseAmount + rawServiceFee(baseAmount) + tipAmount;
  const priorLocalTotal =
    priorLocalTarget + grossUpLegacyFlutterwaveFee(priorLocalTarget);

  const legacyTotals = calculateLegacyCheckoutTotals(
    baseAmount,
    "flutterwave",
    tipAmount,
  );

  const chargedKobo = Math.round(chargedAmount * 100);

  return {
    ok:
      Number.isFinite(chargedAmount) &&
      Number.isFinite(baseAmount) &&
      baseAmount > 0 &&
      Number.isFinite(tipAmount) &&
      tipAmount >= 0 &&
      (Math.abs(chargedKobo - Math.round(expectedTotal * 100)) <= 1 ||
        (!isInternational &&
          !customerBorne &&
          meta.fee_policy === "independent-v1" &&
          Math.abs(chargedKobo - Math.round(priorLocalTotal * 100)) <= 1) ||
        (!meta.fee_policy &&
          legacyTotals.some(
            (total) => Math.abs(chargedKobo - Math.round(total * 100)) <= 1,
          ))),
    expectedTotal,
  };
}

/**
 * Shared processor for verified Flutterwave charges (used by both the webhook
 * handler and the payment verification endpoint).
 */
export async function processFlutterwaveCharge({
  txRef,
  transactionId,
  verifiedTransaction,
}: FlutterwaveChargeInput): Promise<FlutterwaveChargeResult> {
  const full =
    verifiedTransaction ??
    (await verifyFlutterwaveTransaction(txRef, transactionId));
  const result = await recordCharge(txRef, full);

  if (result.ok) {
    await clearDonorDetails(txRef);
  } else {
    await flagUnrecordedPayment({
      reference: txRef,
      provider: "flutterwave",
      reason: result.reason,
      amount: Number(full?.amount),
      email: full?.customer?.email,
    });
  }
  return result;
}

async function recordCharge(
  txRef: string,
  full: FlutterwaveVerifiedTransaction | null,
): Promise<FlutterwaveChargeResult> {
  if (!full || full.status !== "successful") {
    return { ok: false, reason: "not_successful" };
  }

  if (!full.tx_ref || String(full.tx_ref) !== txRef) {
    console.error(
      `[Flutterwave] Reference mismatch for ${txRef}: verified transaction belongs to ${full.tx_ref ?? "missing"}`,
    );
    return { ok: false, reason: "reference_mismatch" };
  }

  if (!full.currency || String(full.currency).toUpperCase() !== "NGN") {
    console.error(
      `[Flutterwave] Unexpected currency for ${txRef}: ${full.currency ?? "missing"}`,
    );
    return { ok: false, reason: "currency_mismatch" };
  }

  const meta = full.meta || {};

  if (String(meta.pledge_flow) === "authorization") {
    const { processPledgeAuthorizationSuccess } =
      await import("@/lib/payments/pledge-provider");

    return processPledgeAuthorizationSuccess(txRef, "flutterwave");
  }

  if (String(meta.pledge_flow) === "scheduled_charge") {
    const { processPledgeScheduledChargeSuccess } =
      await import("@/lib/payments/pledge-provider");

    return processPledgeScheduledChargeSuccess(txRef, "flutterwave");
  }

  const donorEmail = String(meta.email || full.customer?.email || "");
  const isAnonymous = parseBooleanMeta(meta.is_anonymous);
  const chargedAmount = Number(full.amount);

  // Flutterwave reports `charged_amount` above `amount` only when it billed the donor its fee.
  // The donor has already paid, so flag the misconfiguration instead of rejecting the gift.
  if (
    meta.fee_bearer === "customer" &&
    Number(full.charged_amount) <= chargedAmount
  ) {
    console.error(
      `[Flutterwave] ${txRef} was initialized with customer-borne fees but charged_amount (${full.charged_amount}) does not exceed amount (${chargedAmount}); confirm "Charge my customers" is enabled in the Flutterwave dashboard.`,
    );
  }

  if (meta.wishlist_item_id) {
    const baseAmount = Number(meta.amount);
    const check = hasExpectedFlutterwaveTotal(
      chargedAmount,
      baseAmount,
      0,
      meta,
    );

    if (!check.ok) {
      console.error(
        `[Flutterwave] Amount mismatch for ${txRef}: charged ${chargedAmount}, metadata implies ${check.expectedTotal} (service fee env: ${process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE ?? "unset"}) - not recording contribution`,
      );
      return { ok: false, reason: "amount_mismatch" };
    }

    const { recordWishlistContribution } =
      await import("@/actions/wishlists/wishlist-actions");

    await recordWishlistContribution(
      String(meta.wishlist_item_id),
      meta.user_id ? String(meta.user_id) : null,
      {
        amount: baseAmount,
        name: String(meta.customer_name || ""),
        email: donorEmail,
        message: String(meta.message || ""),
        isAnonymous,
      },
      txRef,
      "flutterwave",
    );
    revalidateLiveAnnouncements();

    return { ok: true, reason: "wishlist_contribution_created" };
  }

  if (!meta.cause_id) {
    return { ok: false, reason: "missing_target_id" };
  }

  const baseAmount = Number(meta.amount);
  const tipAmount = Number(meta.tip_amount || 0);

  const check = hasExpectedFlutterwaveTotal(
    chargedAmount,
    baseAmount,
    tipAmount,
    meta,
  );

  if (!check.ok) {
    console.error(
      `[Flutterwave] Amount mismatch for ${txRef}: charged ${chargedAmount}, metadata implies ${check.expectedTotal} (service fee env: ${process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE ?? "unset"}) - not recording donation`,
    );
    return { ok: false, reason: "amount_mismatch" };
  }

  const { createDonation } = await import("@/lib/donations/create-donation");

  await createDonation(
    String(meta.cause_id),
    meta.user_id ? String(meta.user_id) : null,
    {
      amount: baseAmount,
      name: String(meta.customer_name || ""),
      email: donorEmail,
      message: String(meta.message || ""),
      isAnonymous,
      tip_amount: tipAmount,
    },
    undefined,
    txRef,
    "flutterwave",
    meta.ref_v1 ? String(meta.ref_v1) : undefined,
  );
  revalidateLiveAnnouncements();

  return { ok: true, reason: "donation_created" };
}
