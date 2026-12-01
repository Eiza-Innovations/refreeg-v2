"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { BreetReceipt } from "@/types/breet-checkout-types";

export function useBreetPaymentStatus(causeId: string, checkoutToken?: string) {
  const [receipt, setReceipt] = useState<BreetReceipt | null>(null);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [pollError, setPollError] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("awaiting_payment");
  const router = useRouter();

  useEffect(() => {
    if (!checkoutToken) {
      setReceipt(null);
      setIsConfirmed(false);
      setPollError("");
      setPaymentStatus("awaiting_payment");
      return;
    }
    const headers = { "x-breet-checkout": checkoutToken };
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch(
          `/api/webhooks/breet?checkStatus=true&causeId=${encodeURIComponent(causeId)}`,
          {
            headers,
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (controller.signal.aborted) return;
        if (response.status === 403) {
          setPollError(
            "This checkout has expired. If you already sent USDT, contact support with your transaction reference.",
          );
          return;
        }
        if (!response.ok) throw new Error("Status unavailable");
        const result = await response.json();
        if (controller.signal.aborted) return;
        setPollError("");
        if (typeof result.paymentStatus === "string")
          setPaymentStatus(result.paymentStatus);
        if (result.hasNewDonation === true) {
          setReceipt(result.receipt ?? null);
          setIsConfirmed(true);
          localStorage.removeItem("donationAttempt");
          router.refresh();
          return;
        }
      } catch {
        if (!controller.signal.aborted)
          setPollError(
            "Payment status is temporarily unavailable. We will keep checking.",
          );
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 3000);
    }
    timer = setTimeout(poll, 3000);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [checkoutToken, causeId, router]);

  return { receipt, isConfirmed, pollError, paymentStatus };
}
