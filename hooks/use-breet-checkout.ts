"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useBreetPaymentStatus } from "@/hooks/use-breet-payment-status";
import { useToast } from "@/hooks/use-toast";
import { useValidator } from "@/hooks/use-validator";
import { breetDonationSchema } from "@/lib/schemas/breet-donation.schema";
import {
  parseCryptoAmount,
  CRYPTO_MINIMUM_USDT,
} from "@/lib/payments/breet-estimate";
import type {
  BreetCheckoutForm,
  BreetCheckoutPayment,
  BreetQuote,
  BreetCryptoDonationModalProps,
} from "@/types/breet-checkout-types";

export function useBreetCheckout({
  causeId,
  donorId,
}: Pick<BreetCryptoDonationModalProps, "causeId" | "donorId">) {
  const [form, setForm] = useState<BreetCheckoutForm>({
    preset: CRYPTO_MINIMUM_USDT,
    other: "",
    receiptEmail: "",
  });
  const { receiptEmail } = form;
  const amount = form.preset === "other" ? form.other : String(form.preset);
  const parsedAmount = parseCryptoAmount(amount);
  const { errors, validate, clearError } = useValidator({
    store: { amount, receiptEmail },
    schema: breetDonationSchema,
  });
  const [quote, setQuote] = useState<BreetQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [paymentData, setPaymentData] = useState<BreetCheckoutPayment | null>(
    null,
  );
  const requestRef = useRef<AbortController | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { toast } = useToast();
  const paymentStatus = useBreetPaymentStatus(
    causeId,
    isOpen ? paymentData?.checkoutToken : undefined,
  );

  const checkout = useMutation({
    async mutationFn({
      amount,
      signal,
    }: {
      amount: string;
      signal: AbortSignal;
    }) {
      const response = await fetch("/api/webhooks/breet/get-address", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ causeId, donorId, amount, receiptEmail }),
        signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (
        !result.success ||
        typeof result.address !== "string" ||
        !result.address ||
        typeof result.checkoutToken !== "string"
      ) {
        throw new Error("The checkout response is missing payment details.");
      }
      return result;
    },
    onSuccess(result, { signal }) {
      if (signal.aborted) return;
      setPaymentData({
        address: result.address,
        checkoutToken: result.checkoutToken,
      });
      if (result.quote) setQuote(result.quote);
    },
  });
  const loading = checkout.isPending;

  useEffect(
    () => () => {
      requestRef.current?.abort();
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!isOpen || paymentData || loading) return;
    const controller = new AbortController();
    setQuote(null);
    setQuoteLoading(false);
    if (parsedAmount === null) return;
    setQuoteLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/webhooks/breet/quote?amount=${encodeURIComponent(amount)}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) throw new Error("Quote unavailable");
        const result = await response.json();
        if (!controller.signal.aborted) setQuote(result);
      } catch {
        if (!controller.signal.aborted) setQuote(null);
      } finally {
        if (!controller.signal.aborted) setQuoteLoading(false);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, amount, parsedAmount, paymentData, loading]);

  const canContinue =
    quote !== null && quote.amount === parsedAmount && !quoteLoading;

  function initializeCryptoCheckout() {
    if (!validate() || checkout.isPending || !canContinue) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setPaymentData(null);
    checkout.mutate({ amount, signal: controller.signal });
  }

  function setFormFields<K extends keyof BreetCheckoutForm>(
    key: K,
    value: BreetCheckoutForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    if (key !== "receiptEmail") {
      setQuote(null);
      clearError("amount");
    } else clearError("receiptEmail");
  }

  function handleClose() {
    requestRef.current?.abort();
    if (copyTimer.current) clearTimeout(copyTimer.current);
    setIsOpen(false);
    setQuote(null);
    checkout.reset();
    setPaymentData(null);
    setCopied(false);
    clearError("amount");
    clearError("receiptEmail");
    setForm({ preset: CRYPTO_MINIMUM_USDT, other: "", receiptEmail: "" });
  }

  async function copyAddressToClipboard() {
    if (!paymentData) return;
    try {
      await navigator.clipboard.writeText(paymentData.address);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
      toast({ title: "Address copied" });
    } catch {
      toast({
        variant: "destructive",
        title: "Could not copy address",
        description: "Select and copy the address manually.",
      });
    }
  }

  return {
    ...paymentStatus,
    form,
    amount,
    showReceiptEmail: !donorId,
    setFormFields,
    errors,
    quote,
    quoteLoading,
    isOpen,
    setIsOpen,
    loading,
    copied,
    paymentData,
    error: checkout.error?.message,
    canContinue,
    initializeCryptoCheckout,
    handleClose,
    copyAddressToClipboard,
  };
}
