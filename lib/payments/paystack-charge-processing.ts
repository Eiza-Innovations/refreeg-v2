import { createDonation } from "@/lib/donations/create-donation";
import { creditWalletForDonation } from "@/lib/money-wallet/credit-donation";
import { isMoneyWalletEnabled } from "@/lib/money-wallet/config";
import { revalidateLiveAnnouncements } from "@/lib/causes/live-announcements";
import { verifyTransactionFull } from "@/services/payment-provider";
import { findPaystackIntentMetadata } from "@/lib/payments/paystack-payment-intent";
import { calculateLegacyCheckoutTotals } from "@/lib/payments/legacy-fees";
import {
  calculatePaymentBreakdown,
  parseBooleanMeta,
} from "@/lib/payments/fee-breakdown";
import {
  processPledgeAuthorizationSuccess,
  processPledgeScheduledChargeSuccess,
} from "@/lib/payments/pledge-provider";
import type {
  PaystackChargeResult,
  VerifiedPaystackTx,
} from "@/types/payment-types";

export function expectedKoboFor(
  full: VerifiedPaystackTx,
  giftNaira: number,
  tipNaira: number,
): { ok: boolean; chargedKobo: number; expectedTotalNaira: number } {
  const isInternational = parseBooleanMeta(full.metadata?.is_international);
  const expectedTotalNaira = calculatePaymentBreakdown({
    amount: giftNaira,
    provider: "paystack",
    tipAmount: tipNaira,
    isInternational,
  }).totalCharge;

  const expectedTotalKobo = Math.round(expectedTotalNaira * 100);
  const legacyTotalsKobo = calculateLegacyCheckoutTotals(
    giftNaira,
    "paystack",
    tipNaira,
  ).map((total) => Math.round(total * 100));

  const chargedKobo = Number(full.amount);

  return {
    ok:
      Number.isFinite(chargedKobo) &&
      Number.isFinite(giftNaira) &&
      giftNaira > 0 &&
      Number.isFinite(tipNaira) &&
      tipNaira >= 0 &&
      (chargedKobo === expectedTotalKobo ||
        (!full.metadata?.fee_policy && legacyTotalsKobo.includes(chargedKobo))),
    chargedKobo,
    expectedTotalNaira,
  };
}

export async function processSuccessfulCharge(
  reference: string,
  verifiedTransaction?: VerifiedPaystackTx,
): Promise<PaystackChargeResult> {
  const full =
    verifiedTransaction ??
    ((await verifyTransactionFull(
      reference,
      "paystack",
    )) as VerifiedPaystackTx);

  if (full.status !== "success") {
    return { ok: false, reason: "not_success" };
  }

  if (full.currency && String(full.currency).toUpperCase() !== "NGN") {
    return { ok: false, reason: "currency_mismatch" };
  }

  const meta = full.metadata || {};

  if (String(meta.pledge_flow) === "authorization") {
    return processPledgeAuthorizationSuccess(reference, "paystack");
  }

  if (String(meta.pledge_flow) === "scheduled_charge") {
    return processPledgeScheduledChargeSuccess(reference, "paystack");
  }

  if (meta.wishlist_item_id) {
    const giftNaira = Number(meta.amount);
    const check = expectedKoboFor(full, giftNaira, 0);

    if (!check.ok) {
      console.error(
        `[Paystack] Amount mismatch for ${reference}: charged ${check.chargedKobo} kobo, metadata implies ${Math.round(check.expectedTotalNaira * 100)} kobo (service fee env: ${process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE ?? "unset"}) - not recording contribution`,
      );
      return { ok: false, reason: "amount_mismatch" };
    }

    const { recordWishlistContribution } =
      await import("@/lib/wishlist/contributions");
    const { getWishlistGiftByReference } =
      await import("@/actions/wishlists/wishlist-actions");
    await recordWishlistContribution(
      String(meta.wishlist_item_id),
      meta.user_id ? String(meta.user_id) : null,
      {
        amount: giftNaira,
        name: String(meta.customer_name || ""),
        email: String(meta.email || ""),
        message: String(meta.message || ""),
        isAnonymous: parseBooleanMeta(meta.is_anonymous),
      },
      reference,
      "paystack",
    );

    const summary = await getWishlistGiftByReference?.(reference)?.catch(
      () => null,
    );
    revalidateLiveAnnouncements();

    return {
      ok: true,
      reason: "wishlist_contribution_created",
      gift: summary?.success ? summary.data : null,
    };
  }

  if (reference) {
    const { findWishlistPaymentIntent, recordWishlistContribution } =
      await import("@/lib/wishlist/contributions");
    const { getWishlistGiftByReference } =
      await import("@/actions/wishlists/wishlist-actions");
    const intent = await findWishlistPaymentIntent(reference);

    if (intent && intent.item_id) {
      const giftNaira = Number(intent.amount);
      const check = expectedKoboFor(full, giftNaira, 0);

      if (!check.ok) {
        console.error(
          `[Paystack] Amount mismatch for ${reference}: charged ${check.chargedKobo} kobo, intent implies ${Math.round(check.expectedTotalNaira * 100)} kobo (service fee env: ${process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE ?? "unset"}) - not recording contribution`,
        );
        return { ok: false, reason: "amount_mismatch" };
      }

      await recordWishlistContribution(
        intent.item_id,
        intent.user_id,
        {
          amount: giftNaira,
          name: intent.name ?? "",
          email: intent.email ?? "",
          message: intent.message ?? "",
          isAnonymous: intent.is_anonymous,
        },
        reference,
        "paystack",
      );

      const summary = await getWishlistGiftByReference?.(reference)?.catch(
        () => null,
      );
      revalidateLiveAnnouncements();

      return {
        ok: true,
        reason: "wishlist_contribution_created",
        gift: summary?.success ? summary.data : null,
      };
    }
  }

  if (
    String(meta.purpose) === "card_setup" ||
    String(meta.cause_id) === "card_setup"
  ) {
    return { ok: true, reason: "card_setup_verified" };
  }

  const intentMeta = meta.cause_id
    ? null
    : (await findPaystackIntentMetadata(reference))?.metadata;
  const donationMeta = meta.cause_id ? meta : intentMeta;
  if (!donationMeta?.cause_id) {
    return { ok: false, reason: "missing_cause_id" };
  }

  const donationNaira = Number(donationMeta.amount);
  const tipNaira = Number(donationMeta.tip_amount || 0);
  const check = expectedKoboFor(
    { ...full, metadata: donationMeta },
    donationNaira,
    tipNaira,
  );

  if (!check.ok) {
    console.error(
      `[Paystack] Amount mismatch for ${reference}: charged ${check.chargedKobo} kobo, metadata implies ${Math.round(check.expectedTotalNaira * 100)} kobo (service fee env: ${process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE ?? "unset"}) - not recording donation`,
    );
    return { ok: false, reason: "amount_mismatch" };
  }

  // Never credit a split charge: the creator already has it, whatever the metadata
  // says. A charge that lost its metadata is owed when the wallet is on.
  const owedToWallet =
    !full.subaccount?.subaccount_code &&
    (intentMeta ? isMoneyWalletEnabled : meta.settlement === "wallet");

  await createDonation(
    String(donationMeta.cause_id),
    donationMeta.user_id ? String(donationMeta.user_id) : null,
    {
      amount: donationNaira,
      name: String(donationMeta.customer_name || ""),
      email: String(donationMeta.email || ""),
      message: String(donationMeta.message || ""),
      isAnonymous: parseBooleanMeta(donationMeta.is_anonymous),
      tip_amount: tipNaira,
    },
    undefined,
    reference,
    "paystack",
    donationMeta.ref_v1 ? String(donationMeta.ref_v1) : undefined,
  );
  // After the donation: a retry skips the existing row and lands here again.
  if (owedToWallet) {
    await creditWalletForDonation(
      reference,
      String(donationMeta.cause_id),
      donationNaira,
    );
  }
  revalidateLiveAnnouncements();

  return { ok: true, reason: "donation_created" };
}
