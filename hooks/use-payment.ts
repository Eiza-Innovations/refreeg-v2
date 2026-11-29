"use client";
import { useState, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { useQuery } from "@tanstack/react-query";
import { TransactionData, PaymentProviderType } from "@/types";
import {
  getGiftByReference,
  type GiftDetails,
} from "@/actions/donations/gift-actions";
import { toast } from "@/hooks/use-toast";
import { trackFunnelStep } from "@/lib/campaign-analytics/track-funnel";

interface UsePaymentReturn {
  initializePayment: (data: TransactionData) => Promise<void>;
  initializePledgeCheckout: (input: {
    pledgeId: string;
    guestToken?: string | null;
  }) => Promise<void>;
  verifyPayment: (
    reference: string,
    provider?: PaymentProviderType,
    transactionId?: string,
  ) => Promise<boolean>;
  isLoading: boolean;
  error: string | null;
}

async function verifyPaymentRequest(
  reference: string,
  provider?: PaymentProviderType,
  transactionId?: string,
): Promise<true> {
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

  if (!result.verified) {
    throw new Error("Payment verification failed");
  }

  localStorage.removeItem("payment_reference");
  localStorage.removeItem("payment_provider");
  return true;
}

export function useVerifyPledgePayment(reference: string | null) {
  return useQuery({
    queryKey: ["verify-pledge-payment", reference],
    enabled: Boolean(reference),
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      await verifyPaymentRequest(reference!);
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
      await verifyPaymentRequest(
        finalReference!,
        (providerQuery as PaymentProviderType | null) ?? undefined,
        transactionId || undefined,
      );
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

export function usePaymentProviderSelect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { initializePayment, isLoading } = usePayment();
  const [selectedProvider, setSelectedProvider] =
    useState<PaymentProviderType | null>(null);
  const [txData, setTxData] = useState<TransactionData | null>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem("pending_payment_data");
    if (!stored) {
      const causeId = searchParams.get("causeId");
      router.replace(causeId ? `/campaigns/${causeId}` : "/causes");
      return;
    }
    setTxData(JSON.parse(stored));
  }, [router, searchParams]);

  const handleSelectProvider = async (provider: PaymentProviderType) => {
    if (!txData || isLoading) return;
    setSelectedProvider(provider);

    try {
      const data = { ...txData, paymentProvider: provider };

      // If Flutterwave, swap the subaccount to the Flutterwave subaccount ID, or clear it if none
      if (provider === "flutterwave") {
        const flwSub = (
          txData as TransactionData & { _flutterwaveSubAccountId?: string }
        )._flutterwaveSubAccountId;
        if (flwSub) {
          data.subaccounts = [
            {
              subaccount: flwSub,
              share: data.subaccounts?.[0]?.share || data.amount * 100,
            },
          ];
        } else {
          // DO NOT send Paystack subaccount IDs to Flutterwave!
          data.subaccounts = [];
        }
      }

      await initializePayment(data);
    } catch {
      setSelectedProvider(null);
    }
  };

  const total = txData
    ? txData.amount +
      txData.serviceFee +
      (txData.providerFee || 0) +
      (txData.tipAmount || 0)
    : 0;

  return {
    txData,
    total,
    selectedProvider,
    isLoading,
    handleSelectProvider,
  };
}

export const usePayment = (): UsePaymentReturn => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initializePayment = useCallback(async (data: TransactionData) => {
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

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to initialize payment");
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

      // Shown on the declined screen, where no donation record exists.
      localStorage.setItem("payment_amount", String(data.amount));

      window.location.href = result.data.authorization_url;
    } catch (error) {
      console.error("Payment initialization failed:", error);
      setError("Failed to initialize payment. Please try again.");
      toast({
        title: "Failed to initialize payment. Please try again.",
        description: "Please try again.",
        variant: "destructive",
      });
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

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
    ): Promise<boolean> => {
      try {
        setIsLoading(true);
        setError(null);
        return await verifyPaymentRequest(reference, provider, transactionId);
      } catch (err) {
        console.error("Payment verification failed:", err);
        setError(
          err instanceof Error ? err.message : "Failed to verify payment",
        );
        return false;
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
