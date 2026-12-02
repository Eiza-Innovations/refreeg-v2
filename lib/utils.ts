import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  calculatePaymentBreakdown,
  grossUpProviderFeeForTarget,
  rawServiceFee,
  SERVICE_FEE_CAP_NAIRA,
} from "@/lib/payments/fee-breakdown";
import type { PaymentProvider } from "@/types/payment-types";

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

const LEGACY_TOTAL_FEE_CAP_NAIRA = 10000;

export function grossUpLegacyFlutterwaveFee(netTarget: number): number {
  if (!Number.isFinite(netTarget) || netTarget <= 0) return 0;
  return Math.ceil(netTarget / (1 - 0.014) - netTarget);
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

  const providerFee =
    provider === "flutterwave"
      ? grossUpLegacyFlutterwaveFee(amount + baseServiceFee)
      : grossUpProviderFeeForTarget(amount + baseServiceFee, provider);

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
  const legacyTarget = amount + serviceFee + tip;
  return [
    legacyTarget +
      (provider === "flutterwave"
        ? grossUpLegacyFlutterwaveFee(legacyTarget)
        : grossUpProviderFeeForTarget(legacyTarget, provider)),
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
  isInternational = false,
): number =>
  calculatePaymentBreakdown({
    amount: donationAmount,
    provider,
    tipAmount,
    isInternational,
  }).providerFee;
