import { isLocalOnlyPaystackChannel } from "@/lib/payments/fee-breakdown";
import type {
  SelectPaymentProviderInput,
  SelectPaymentProviderResult,
} from "@/types/payment-types";

const PAYSTACK_LOCKED_CHANNELS = new Set([
  "saved_card",
  "apple_pay",
  "opay",
  "ussd",
  "bank_transfer",
]);

function isPaystackLockedChannel(channel?: string | null): boolean {
  if (!channel) return false;
  const normalized = channel.trim().toLowerCase();
  return (
    PAYSTACK_LOCKED_CHANNELS.has(normalized) ||
    isLocalOnlyPaystackChannel(normalized)
  );
}

/**
 * Deterministically picks the best payment provider (Paystack vs Flutterwave)
 * and optional failover provider based on health, channel locks, split
 * readiness, and donor fee cost.
 */
export function selectPaymentProvider(
  input: SelectPaymentProviderInput = {},
): SelectPaymentProviderResult {
  const paystackAvailable =
    input.paystackAvailable ??
    process.env.NEXT_PUBLIC_PAYSTACK_DISABLED !== "true";
  const flutterwaveConfigured = input.flutterwaveConfigured ?? true;

  const recurringOrSavedCard =
    Boolean(input.isRecurringPledge) ||
    input.channel?.trim().toLowerCase() === "saved_card";

  if (input.ownerPayoutAbroad) {
    const usable = flutterwaveConfigured && !recurringOrSavedCard;
    return {
      primaryProvider: usable ? "flutterwave" : null,
      fallbackProvider: null,
      reason: usable ? "split_readiness" : "no_provider_available",
    };
  }

  if (!paystackAvailable && !flutterwaveConfigured) {
    return {
      primaryProvider: null,
      fallbackProvider: null,
      reason: "no_provider_available",
    };
  }

  if (!paystackAvailable) {
    return {
      primaryProvider: "flutterwave",
      fallbackProvider: null,
      reason: "paystack_unavailable",
    };
  }

  if (!flutterwaveConfigured) {
    return {
      primaryProvider: "paystack",
      fallbackProvider: null,
      reason: "flutterwave_unavailable",
    };
  }

  if (recurringOrSavedCard || isPaystackLockedChannel(input.channel)) {
    return {
      primaryProvider: "paystack",
      fallbackProvider: recurringOrSavedCard ? null : "flutterwave",
      reason: "channel_locked",
    };
  }

  if (input.ownerSubaccounts) {
    const paystackReady = Boolean(input.ownerSubaccounts.hasPaystackSubaccount);
    const flutterwaveReady = Boolean(
      input.ownerSubaccounts.hasFlutterwaveSubaccount ||
      input.ownerSubaccounts.canProvisionFlutterwave,
    );

    if (paystackReady && !flutterwaveReady) {
      return {
        primaryProvider: "paystack",
        fallbackProvider: null,
        reason: "split_readiness",
      };
    }

    if (flutterwaveReady && !paystackReady) {
      return {
        primaryProvider: "flutterwave",
        fallbackProvider: null,
        reason: "split_readiness",
      };
    }
  }

  const normalizedCurrency = input.currency?.trim().toUpperCase();
  const isNonNgn = Boolean(normalizedCurrency && normalizedCurrency !== "NGN");

  if (input.isInternational || isNonNgn) {
    return {
      primaryProvider: "flutterwave",
      fallbackProvider: "paystack",
      reason: "international_pricing",
    };
  }

  return {
    primaryProvider: "paystack",
    fallbackProvider: "flutterwave",
    reason: "local_pricing",
  };
}
