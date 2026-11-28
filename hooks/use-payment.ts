"use client";
import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { TransactionData, PaymentProviderType } from "@/types";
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

export const usePayment = (): UsePaymentReturn => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initializePayment = useCallback(async (data: TransactionData) => {
    try {
      setIsLoading(true);
      setError(null);
      trackFunnelStep(data.causeId, "amount", { amount: Number(data.amount) });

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

      trackFunnelStep(data.causeId, "payment", {
        amount: Number(data.amount),
        reference: result.data.reference,
      });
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
