import type {
  PaymentBreakdownInput,
  PaymentFeeBreakdown,
  PaymentProvider,
  ProviderChargeSplitInput,
  ProviderChargeSplitResult,
} from "@/types/payment-types";

export const SERVICE_FEE_CAP_NAIRA = 10_000;
export const PAYSTACK_LOCAL_RATE = 0.015;
export const PAYSTACK_LOCAL_FEE_CAP_NAIRA = 2_000;
export const PAYSTACK_FLAT_THRESHOLD_NAIRA = 2_500;
export const PAYSTACK_FLAT_FEE_NAIRA = 100;
const PAYSTACK_INTERNATIONAL_RATE = 0.039;
// Flutterwave bills Nigerian merchants 2.0% local / 3.8% international plus 7.5% VAT on fees.
const FLUTTERWAVE_LOCAL_EFFECTIVE_RATE = 0.02 * 1.075; // 2.15%
const FLUTTERWAVE_INTERNATIONAL_EFFECTIVE_RATE = 0.038 * 1.075; // 4.085%

export const PAYSTACK_LOCAL_CHANNELS = [
  "card",
  "bank",
  "ussd",
  "qr",
  "mobile_money",
  "bank_transfer",
  "eft",
] as const;

export const PAYSTACK_INTERNATIONAL_CHANNELS = ["card", "apple_pay"] as const;

const PAYSTACK_LOCAL_ONLY_MOBILE_CHANNELS = new Set([
  "bank_transfer",
  "ussd",
  "opay",
]);

export function isLocalOnlyPaystackChannel(channel?: unknown): boolean {
  if (typeof channel !== "string") return false;
  return PAYSTACK_LOCAL_ONLY_MOBILE_CHANNELS.has(channel.trim().toLowerCase());
}

export function parseBooleanMeta(value: unknown): boolean {
  return value === true || String(value).trim().toLowerCase() === "true";
}

export function rawServiceFee(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;

  const serviceFeePercentage = Number(
    process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE || "0",
  );

  if (!Number.isFinite(serviceFeePercentage) || serviceFeePercentage <= 0) {
    return 0;
  }

  const fee = Math.round(amount * (serviceFeePercentage / 100));
  return fee > 0 ? Math.min(fee, SERVICE_FEE_CAP_NAIRA) : 0;
}

export function grossUpProviderFeeForTarget(
  netTarget: number,
  provider: PaymentProvider,
  isInternational = false,
): number {
  if (!Number.isFinite(netTarget) || netTarget <= 0) return 0;

  if (provider === "flutterwave") {
    const rate = isInternational
      ? FLUTTERWAVE_INTERNATIONAL_EFFECTIVE_RATE
      : FLUTTERWAVE_LOCAL_EFFECTIVE_RATE;
    return Math.ceil(netTarget / (1 - rate) - netTarget);
  }

  if (isInternational) {
    // Paystack international cards & Apple Pay charge 3.9% + ₦100 with no fee cap.
    const total = Math.ceil(
      (netTarget + PAYSTACK_FLAT_FEE_NAIRA) / (1 - PAYSTACK_INTERNATIONAL_RATE),
    );
    return total - netTarget;
  }

  const totalWithoutFlat = Math.ceil(netTarget / (1 - PAYSTACK_LOCAL_RATE));
  if (totalWithoutFlat < PAYSTACK_FLAT_THRESHOLD_NAIRA) {
    return totalWithoutFlat - netTarget;
  }

  const totalWithFlat = Math.ceil(
    (netTarget + PAYSTACK_FLAT_FEE_NAIRA) / (1 - PAYSTACK_LOCAL_RATE),
  );
  return Math.min(totalWithFlat - netTarget, PAYSTACK_LOCAL_FEE_CAP_NAIRA);
}

/**
 * Single authoritative fee and split breakdown shared across web, mobile,
 * provider initializers, and webhook verifiers.
 * Service fees are capped independently of processing fees so campaigns always
 * receive the full `donationAmount`; RefreeG clears `serviceFee + commission + tip`
 * minus the provider fee it bears. For wishlists, `commission` is folded into the
 * provider split so the creator subaccount receives `donationAmount - commission`
 * (= net) directly at settlement — no custody, no escrow. Campaigns pass
 * commission=0 and get the prior behaviour byte-for-byte.
 */
export function calculatePaymentBreakdown({
  amount,
  provider = "paystack",
  tipAmount = 0,
  isInternational = false,
  commission = 0,
}: PaymentBreakdownInput): PaymentFeeBreakdown {
  const safeDonation = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const safeTip = Number.isFinite(tipAmount) && tipAmount > 0 ? tipAmount : 0;
  const safeCommission =
    Number.isFinite(commission) && commission > 0 ? commission : 0;
  const normalizedIntl = Boolean(isInternational);

  const serviceFee = safeDonation > 0 ? rawServiceFee(safeDonation) : 0;
  // The provider fee is grossed up on (donation + service + tip). Commission is
  // settled inside the creator subaccount's reduced share, not added to the
  // gross-up base, so it does not change the processor fee on a given gift.
  const netTarget = safeDonation + serviceFee + safeTip;
  const providerFee =
    safeDonation > 0
      ? grossUpProviderFeeForTarget(netTarget, provider, normalizedIntl)
      : 0;

  const totalCharge = safeDonation + serviceFee + providerFee + safeTip;
  // RefreeG's net revenue (before the processor fee it bears) = service + commission + tip.
  const platformNetShare = serviceFee + safeCommission + safeTip;
  // Both Paystack (bearer: "account") and Flutterwave (transaction_charge_type:
  // "flat") deduct gateway fees + VAT from RefreeG's split share. The split
  // share therefore carries service + provider fee + commission + tip, and the
  // creator subaccount receives totalCharge - providerSplitCharge = donation - commission.
  const providerSplitCharge =
    serviceFee + providerFee + safeCommission + safeTip;

  return {
    donationAmount: safeDonation,
    serviceFee,
    providerFee,
    tipAmount: safeTip,
    commission: safeCommission,
    totalCharge,
    platformNetShare,
    providerSplitCharge,
    isInternational: normalizedIntl,
    paystackChannels: normalizedIntl
      ? PAYSTACK_INTERNATIONAL_CHANNELS
      : PAYSTACK_LOCAL_CHANNELS,
  };
}

export function calculateServiceFee(
  amount: number,
  _provider: PaymentProvider = "paystack",
): number {
  return rawServiceFee(amount);
}

export function calculateProviderFee(
  donationAmount: number,
  provider: PaymentProvider = "paystack",
  tipAmount = 0,
  isInternational = false,
): number {
  return calculatePaymentBreakdown({
    amount: donationAmount,
    provider,
    tipAmount,
    isInternational,
  }).providerFee;
}

/**
 * Computes checkout and split totals for gateway clients (`services/paystack.ts`,
 * `services/flutterwave.ts`) from `calculatePaymentBreakdown`, preserving explicit
 * fee overrides when a caller supplies a custom fee schedule (e.g. fee-free pledges).
 */
export function resolveProviderChargeSplit(
  input: ProviderChargeSplitInput,
  provider: PaymentProvider,
): ProviderChargeSplitResult {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Invalid payment amount");
  }

  const isInternational = Boolean(input.isInternational);
  const defaults = calculatePaymentBreakdown({
    amount: input.amount,
    provider,
    tipAmount: input.tipAmount ?? 0,
    isInternational,
    commission: input.commission,
  });

  if (
    input.serviceFee !== undefined &&
    (!Number.isFinite(input.serviceFee) || input.serviceFee < 0)
  ) {
    throw new Error("Invalid serviceFee");
  }
  if (
    input.providerFee !== undefined &&
    (!Number.isFinite(input.providerFee) || input.providerFee < 0)
  ) {
    throw new Error("Invalid providerFee");
  }

  const hasExplicitFees =
    input.serviceFee !== undefined || input.providerFee !== undefined;
  const serviceFee = input.serviceFee ?? defaults.serviceFee;
  const providerFee =
    input.providerFee ?? (hasExplicitFees ? 0 : defaults.providerFee);
  const { tipAmount, commission } = defaults;
  const totalCharge =
    defaults.donationAmount + serviceFee + providerFee + tipAmount;
  // RefreeG's split share carries service + provider fee + commission + tip;
  // creator subaccount receives totalCharge - providerSplitCharge = donation - commission.
  const providerSplitCharge = serviceFee + providerFee + commission + tipAmount;

  // Never permit Apple Pay on a local 1.5% pricing quote.
  const requestedChannels = input.channels?.length
    ? isInternational
      ? input.channels
      : input.channels.filter(
          (channel) => String(channel).trim().toLowerCase() !== "apple_pay",
        )
    : [];
  const channels = requestedChannels.length
    ? requestedChannels
    : [...defaults.paystackChannels];

  return {
    totalCharge,
    providerSplitCharge,
    serviceFee,
    providerFee,
    tipAmount,
    commission,
    isInternational,
    channels,
  };
}
