import {
  grossUpProviderFeeForTarget,
  PAYSTACK_FLAT_FEE_NAIRA,
  PAYSTACK_FLAT_THRESHOLD_NAIRA,
  PAYSTACK_LOCAL_FEE_CAP_NAIRA,
  PAYSTACK_LOCAL_RATE,
  rawServiceFee,
  SERVICE_FEE_CAP_NAIRA,
} from "@/lib/payments/fee-breakdown";
import type { PaymentProvider } from "@/types/payment-types";

const LEGACY_TOTAL_FEE_CAP_NAIRA = 10_000;
const FLUTTERWAVE_LEGACY_LOCAL_RATE = 0.014;

/** Historical 1.4% Flutterwave gross-up used prior to the 2% + 7.5% VAT schedule. */
export function grossUpLegacyFlutterwaveFee(netTarget: number): number {
  if (!Number.isFinite(netTarget) || netTarget <= 0) return 0;
  return Math.ceil(netTarget / (1 - FLUTTERWAVE_LEGACY_LOCAL_RATE) - netTarget);
}

/**
 * Legacy (non-grossed-up) provider fee calculation kept strictly so webhook
 * verification accepts in-flight charges initialized prior to gross-up.
 */
export function calculateLegacyProviderFee(
  donationAmount: number,
  provider: PaymentProvider = "paystack",
): number {
  if (!Number.isFinite(donationAmount) || donationAmount <= 0) return 0;

  if (provider === "flutterwave") {
    const fee = grossUpLegacyFlutterwaveFee(donationAmount);
    return Math.min(fee, LEGACY_TOTAL_FEE_CAP_NAIRA);
  }

  const percentageFee = Math.round(donationAmount * PAYSTACK_LOCAL_RATE);
  const flatFee =
    donationAmount > PAYSTACK_FLAT_THRESHOLD_NAIRA
      ? PAYSTACK_FLAT_FEE_NAIRA
      : 0;

  return Math.min(percentageFee + flatFee, PAYSTACK_LOCAL_FEE_CAP_NAIRA);
}

export function calculateLegacyServiceFee(
  amount: number,
  provider: PaymentProvider = "paystack",
): number {
  const baseServiceFee = rawServiceFee(amount);

  if (baseServiceFee <= 0 || !Number.isFinite(amount) || amount <= 0) {
    return 0;
  }

  const providerFee =
    provider === "flutterwave"
      ? grossUpLegacyFlutterwaveFee(amount + baseServiceFee)
      : grossUpProviderFeeForTarget(amount + baseServiceFee, provider);

  const room = Math.max(LEGACY_TOTAL_FEE_CAP_NAIRA - providerFee, 0);

  return Math.min(baseServiceFee, SERVICE_FEE_CAP_NAIRA, room);
}

export function calculateLegacyCheckoutTotals(
  amount: number,
  provider: PaymentProvider,
  tip = 0,
): number[] {
  const serviceFee = calculateLegacyServiceFee(amount, provider);
  const legacyTarget = amount + serviceFee + tip;
  return [
    legacyTarget +
      (provider === "flutterwave"
        ? grossUpLegacyFlutterwaveFee(legacyTarget)
        : grossUpProviderFeeForTarget(legacyTarget, provider)),
    amount + serviceFee + calculateLegacyProviderFee(amount, provider) + tip,
  ];
}
