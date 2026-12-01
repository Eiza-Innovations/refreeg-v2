import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** First letters of the first two words, for avatar fallbacks. */
export function getInitials(name: string, fallback = "?") {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join("") || fallback
  );
}

export function formatCurrency(amount: number, currency = "NGN"): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
  }).format(amount);
}

export function getBaseURL(): string {
  const configured = process.env.NEXT_PUBLIC_BASE_URL;
  if (!configured) return "http://localhost:3000";

  return /^https?:\/\//i.test(configured)
    ? configured
    : `https://${configured}`;
}

type PaymentProvider = "paystack" | "flutterwave";

const SERVICE_FEE_CAP_NAIRA = 10000;
const LEGACY_TOTAL_FEE_CAP_NAIRA = 10000;

function rawServiceFee(amount: number): number {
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

function grossUpProviderFeeForTarget(
  netTarget: number,
  provider: PaymentProvider,
): number {
  if (provider === "flutterwave") {
    return Math.ceil(netTarget / 0.986 - netTarget);
  }

  const totalWithoutFlat = Math.ceil(netTarget / (1 - 0.015));

  if (totalWithoutFlat < 2500) {
    return totalWithoutFlat - netTarget;
  }

  const totalWithFlat = Math.ceil((netTarget + 100) / (1 - 0.015));

  return Math.min(totalWithFlat - netTarget, 2000);
}

/**
 * Legacy (non-grossed-up) provider fee calculation kept strictly so webhook
 * verification accepts in-flight charges initialized prior to gross-up.
 */
export const calculateLegacyProviderFee = (
  donationAmount: number,
  provider: PaymentProvider = "paystack",
): number => {
  if (!Number.isFinite(donationAmount) || donationAmount <= 0) return 0;

  if (provider === "flutterwave") {
    const totalNeeded = donationAmount / 0.986;
    const fee = Math.ceil(totalNeeded - donationAmount);

    return Math.min(fee, LEGACY_TOTAL_FEE_CAP_NAIRA);
  }

  const percentageFee = Math.round(donationAmount * 0.015);
  const flatFee = donationAmount > 2500 ? 100 : 0;

  return Math.min(percentageFee + flatFee, 2000);
};

export const calculateLegacyServiceFee = (
  amount: number,
  provider: PaymentProvider = "paystack",
): number => {
  const baseServiceFee = rawServiceFee(amount);

  if (baseServiceFee <= 0 || !Number.isFinite(amount) || amount <= 0) {
    return 0;
  }

  const providerFee = grossUpProviderFeeForTarget(
    amount + baseServiceFee,
    provider,
  );

  const room = Math.max(LEGACY_TOTAL_FEE_CAP_NAIRA - providerFee, 0);

  return Math.min(baseServiceFee, SERVICE_FEE_CAP_NAIRA, room);
};

export const calculateServiceFee = (
  amount: number,
  _provider: PaymentProvider = "paystack",
): number => rawServiceFee(amount);

export function calculateLegacyCheckoutTotals(
  amount: number,
  provider: PaymentProvider,
  tip = 0,
): number[] {
  const serviceFee = calculateLegacyServiceFee(amount, provider);
  return [
    amount +
      serviceFee +
      grossUpProviderFeeForTarget(amount + serviceFee + tip, provider) +
      tip,
    amount + serviceFee + calculateLegacyProviderFee(amount, provider) + tip,
  ];
}

/**
 * Calculates the grossed-up provider processing fee (in naira) so the payment
 * gateway's fee on the full checkout total is covered and RefreeG still clears
 * `serviceFee + tipAmount` while the campaign subaccount receives `donationAmount`.
 */
export const calculateProviderFee = (
  donationAmount: number,
  provider: PaymentProvider = "paystack",
  tipAmount = 0,
): number => {
  if (!Number.isFinite(donationAmount) || donationAmount <= 0) return 0;

  const safeTip = Number.isFinite(tipAmount) && tipAmount > 0 ? tipAmount : 0;

  const netTarget =
    donationAmount + calculateServiceFee(donationAmount, provider) + safeTip;

  return grossUpProviderFeeForTarget(netTarget, provider);
};
