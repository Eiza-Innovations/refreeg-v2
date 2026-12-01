"use client";
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { useQuery } from "@tanstack/react-query";
import { TransactionData, PaymentProviderType } from "@/types";
import type {
  InitializePaymentOutcome,
  PaymentInitializeError,
  UsePaymentReturn,
  VerifyPaymentOutcome,
} from "@/types/payment-types";
import {
  getGiftByReference,
  type GiftDetails,
} from "@/actions/donations/gift-actions";
import { toast } from "@/hooks/use-toast";
import { trackFunnelStep } from "@/lib/campaign-analytics/track-funnel";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";

export type {
  InitializePaymentOutcome,
  PaymentInitializeError,
  VerifyPaymentOutcome,
} from "@/types/payment-types";

async function verifyPaymentRequest(
  reference: string,
  provider?: PaymentProviderType,
  transactionId?: string,
): Promise<VerifyPaymentOutcome> {
  const resolvedProvider =
    provider || localStorage.getItem("payment_provider") || "paystack";

  const response = await fetch("/api/payments/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      reference,
      provider: resolvedProvider,
      transaction_id: transactionId,
    }),
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.error || "Failed to verify payment");
  }

  if (result.verified) {
    localStorage.removeItem("payment_reference");
    localStorage.removeItem("payment_provider");
  }

  return {
    verified: Boolean(result.verified),
    pending: Boolean(result.pending),
    gift: result.gift ?? null,
  };
}

export function useVerifyPledgePayment(reference: string | null) {
  return useQuery({
    queryKey: ["verify-pledge-payment", reference],
    enabled: Boolean(reference),
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      const outcome = await verifyPaymentRequest(reference!);
      if (!outcome.verified) {
        throw new Error("Payment verification failed");
      }
      await new Promise((resolve) => setTimeout(resolve, 800));
      return true;
    },
  });
}

const PROVIDER_NAMES: Record<string, string> = {
  paystack: "Paystack",
  flutterwave: "Flutterwave",
};

/** The donation row can land a moment after the provider redirects back. */
async function loadGift(reference: string, attempts = 5) {
  for (let i = 0; i < attempts; i++) {
    const gift = await getGiftByReference(reference).catch(() => null);
    if (gift) return gift;
    await new Promise((r) => setTimeout(r, 1200));
  }
  return null;
}

function readPendingPaymentMeta(providerQuery: string | null) {
  try {
    const amount = Number(localStorage.getItem("payment_amount"));
    const provider =
      providerQuery || localStorage.getItem("payment_provider") || "paystack";
    return {
      amount: Number.isFinite(amount) && amount > 0 ? amount : null,
      provider: PROVIDER_NAMES[provider] ?? "Paystack",
    };
  } catch {
    return { amount: null, provider: "Paystack" };
  }
}

export function useVerifyDonationPayment({
  reference,
  txRef,
  transactionId,
  providerQuery,
  paymentStatus,
}: {
  reference: string | null;
  txRef: string | null;
  transactionId: string | null;
  providerQuery: string | null;
  paymentStatus: string | null;
}) {
  const finalReference = reference || txRef;
  const cancelled = paymentStatus === "cancelled";
  const shouldVerify = !cancelled && Boolean(finalReference);

  const query = useQuery({
    queryKey: [
      "verify-donation-payment",
      finalReference,
      providerQuery,
      transactionId,
    ],
    enabled: shouldVerify,
    retry: false,
    staleTime: Infinity,
    queryFn: async (): Promise<{ gift: GiftDetails | null }> => {
      const outcome = await verifyPaymentRequest(
        finalReference!,
        (providerQuery as PaymentProviderType | null) ?? undefined,
        transactionId || undefined,
      );
      if (!outcome.verified) {
        throw new Error("Payment verification failed");
      }
      const gift = await loadGift(finalReference!);
      try {
        localStorage.removeItem("payment_amount");
      } catch {}
      return { gift };
    },
  });

  const status: "loading" | "success" | "failed" =
    cancelled || !finalReference || query.isError
      ? "failed"
      : query.isSuccess
        ? "success"
        : "loading";

  const declined =
    status === "failed"
      ? readPendingPaymentMeta(providerQuery)
      : { amount: null, provider: "Paystack" };

  return {
    status,
    gift: query.data?.gift ?? null,
    declined,
  };
}

function detectInternationalTimezoneFallback(): boolean {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone !== "Africa/Lagos";
  } catch {
    return false;
  }
}

export function usePaymentProviderSelect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { initializePayment, isLoading } = usePayment();
  const [selectedProvider, setSelectedProvider] =
    useState<PaymentProviderType | null>(null);
  const [txData, setTxData] = useState<TransactionData | null>(null);
  const [paystackUnavailable, setPaystackUnavailable] = useState(false);
  const [isInternational, setIsInternationalState] = useState<boolean>(
    detectInternationalTimezoneFallback,
  );
  const userToggledRef = useRef(false);

  const setIsInternational = useCallback((next: boolean) => {
    userToggledRef.current = true;
    setIsInternationalState(next);
  }, []);

  useEffect(() => {
    const stored = sessionStorage.getItem("pending_payment_data");
    if (!stored) {
      const causeId = searchParams.get("causeId");
      router.replace(causeId ? `/campaigns/${causeId}` : "/causes");
      return;
    }
    try {
      const parsed = JSON.parse(stored) as TransactionData;
      setTxData(parsed);
      if (typeof parsed.isInternational === "boolean") {
        userToggledRef.current = true;
        setIsInternationalState(parsed.isInternational);
      }
    } catch {
      sessionStorage.removeItem("pending_payment_data");
      const causeId = searchParams.get("causeId");
      router.replace(causeId ? `/campaigns/${causeId}` : "/causes");
    }
  }, [router, searchParams]);

  useEffect(() => {
    let active = true;
    fetch("/api/geo/region")
      .then((res) => (res.ok ? res.json() : null))
      .then((region: { isInternational?: boolean | null } | null) => {
        if (
          active &&
          !userToggledRef.current &&
          typeof region?.isInternational === "boolean"
        ) {
          setIsInternationalState(region.isInternational);
        }
      })
      .catch(() => {
        // Keep timezone-based default if geo header endpoint is unavailable.
      });

    return () => {
      active = false;
    };
  }, []);

  const { paystackTotal, flutterwaveTotal } = useMemo(() => {
    if (!txData) {
      return { paystackTotal: 0, flutterwaveTotal: 0 };
    }
    const tipAmount = txData.tipAmount || 0;
    return {
      paystackTotal: calculatePaymentBreakdown({
        amount: txData.amount,
        provider: "paystack",
        tipAmount,
        isInternational,
      }).totalCharge,
      flutterwaveTotal: calculatePaymentBreakdown({
        amount: txData.amount,
        provider: "flutterwave",
        tipAmount,
        isInternational,
      }).totalCharge,
    };
  }, [txData, isInternational]);

  const handleSelectProvider = async (provider: PaymentProviderType) => {
    if (!txData || isLoading) return;
    setSelectedProvider(provider);

    try {
      const breakdown = calculatePaymentBreakdown({
        amount: txData.amount,
        provider,
        tipAmount: txData.tipAmount || 0,
        isInternational,
      });

      const data: TransactionData = {
        ...txData,
        paymentProvider: provider,
        serviceFee: breakdown.serviceFee,
        providerFee: breakdown.providerFee,
        isInternational,
      };

      await initializePayment(data);
    } catch (error) {
      const initError = error as PaymentInitializeError;
      if (
        provider === "paystack" &&
        initError?.code === "provider_unavailable" &&
        initError?.fallbackAvailable
      ) {
        setPaystackUnavailable(true);
      }
      setSelectedProvider(null);
    }
  };

  return {
    txData,
    total: paystackUnavailable ? flutterwaveTotal : paystackTotal,
    paystackTotal,
    flutterwaveTotal,
    isInternational,
    setIsInternational,
    selectedProvider,
    isLoading,
    paystackUnavailable,
    handleSelectProvider,
  };
}

export const usePayment = (): UsePaymentReturn => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initializePayment = useCallback(
    async (data: TransactionData): Promise<InitializePaymentOutcome | void> => {
      let alreadyReported = false;
      try {
        setIsLoading(true);
        setError(null);

        if (data.causeId) {
          trackFunnelStep(data.causeId, "amount", {
            amount: Number(data.amount),
          });
        }

        const response = await fetch("/api/payments/initialize", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        });

        const result = await response.json().catch(() => null);

        if (!response.ok || !result?.success) {
          const message = result?.error || "Failed to initialize payment";
          const initError: PaymentInitializeError = new Error(message);
          initError.code = result?.code;
          initError.fallbackAvailable = result?.fallbackAvailable;

          if (
            !initError.code &&
            response.status >= 500 &&
            (data.paymentProvider || "paystack") === "paystack"
          ) {
            initError.code = "provider_unavailable";
            initError.fallbackAvailable = result?.fallbackAvailable ?? true;
          }

          if (!(
            initError.code === "provider_unavailable" &&
            initError.fallbackAvailable
          )) {
            alreadyReported = true;
            setError(message);
            toast({
              title: message,
              variant: "destructive",
            });
          }
          throw initError;
        }

        if (result.code === "overflow_split" && result.quote) {
          return { code: "overflow_split", quote: result.quote };
        }

        if (data.causeId) {
          trackFunnelStep(data.causeId, "payment", {
            amount: Number(data.amount),
            reference: result.data.reference,
          });
        }

        localStorage.setItem("payment_reference", result.data.reference);
        localStorage.setItem(
          "payment_provider",
          data.paymentProvider || "paystack",
        );

        localStorage.setItem("payment_amount", String(data.amount));

        window.location.href = result.data.authorization_url;
      } catch (error) {
        console.error("Payment initialization failed:", error);
        const initError = error as PaymentInitializeError;
        if (!initError.code && !alreadyReported) {
          initError.code = "provider_unavailable";
          initError.fallbackAvailable = false;
        }
        if (
          !alreadyReported &&
          !(
            initError.code === "provider_unavailable" &&
            initError.fallbackAvailable
          )
        ) {
          const message = initError.message || "Failed to initialize payment";
          setError(message);
          toast({
            title: message,
            variant: "destructive",
          });
        }
        throw initError;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const initializePledgeCheckout = useCallback(
    async (input: { pledgeId: string; guestToken?: string | null }) => {
      try {
        setIsLoading(true);
        setError(null);

        const response = await fetch("/api/payments/pledge/initialize", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            pledgeId: input.pledgeId,
            ...(input.guestToken ? { guestToken: input.guestToken } : {}),
          }),
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || "Failed to initialize pledge payment",
          );
        }

        localStorage.setItem("payment_reference", result.data.reference);
        localStorage.setItem("payment_provider", "paystack");

        window.location.href = result.data.authorization_url;
      } catch (error) {
        console.error("Pledge checkout initialization failed:", error);
        setError("Failed to open payment. Please try again.");
        toast({
          title: "Could not start payment",
          description: "Please try again.",
          variant: "destructive",
        });
        throw error;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const verifyPayment = useCallback(
    async (
      reference: string,
      provider?: PaymentProviderType,
      transactionId?: string,
    ): Promise<VerifyPaymentOutcome> => {
      try {
        setIsLoading(true);
        setError(null);
        return await verifyPaymentRequest(reference, provider, transactionId);
      } catch (err) {
        console.error("Payment verification failed:", err);
        setError(
          err instanceof Error ? err.message : "Failed to verify payment",
        );
        return { verified: false, pending: false };
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  return {
    initializePayment,
    initializePledgeCheckout,
    verifyPayment,
    isLoading,
    error,
  };
};
