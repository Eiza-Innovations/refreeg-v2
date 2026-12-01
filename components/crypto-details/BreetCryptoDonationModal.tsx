"use client";

import { useEffect, useRef, useState } from "react";
import {
  parseCryptoAmount,
  CRYPTO_MINIMUM_USDT,
  CRYPTO_MARKUP_PERCENT,
  CRYPTO_PROVIDER_PERCENT,
} from "@/lib/payments/breet-estimate";
import { Input } from "@/components/ui/input";
import type { BreetQuote, BreetReceipt } from "@/types/breet-checkout-types";
import QRCode from "react-qr-code";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Check, CheckCircle2, Copy, Info, Loader2, Wallet } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";

import type {
  BreetCheckoutPayment,
  BreetCryptoDonationModalProps,
} from "@/types/breet-checkout-types";
import { P } from "@/components/marketing/Typography";

const naira = (amount: number) =>
  amount.toLocaleString("en-NG", { style: "currency", currency: "NGN" });

export function BreetCryptoDonationModal({
  causeId,
  donorId,
  triggerClassName,
  triggerLabel = "Donate with Crypto (USDT)",
}: BreetCryptoDonationModalProps) {
  const [amount, setAmount] = useState(String(CRYPTO_MINIMUM_USDT));
  const [quote, setQuote] = useState<BreetQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [receipt, setReceipt] = useState<BreetReceipt | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [paymentData, setPaymentData] = useState<BreetCheckoutPayment | null>(
    null,
  );
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [pollError, setPollError] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("awaiting_payment");
  const requestRef = useRef<AbortController | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { toast } = useToast();
  const router = useRouter();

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
    if (parseCryptoAmount(amount) === null) return;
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
        /* Display unavailable state, never a fabricated rate. */
      } finally {
        if (!controller.signal.aborted) setQuoteLoading(false);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, amount, paymentData, loading]);

  const canContinue =
    quote !== null &&
    quote.amount === parseCryptoAmount(amount) &&
    !quoteLoading;

  async function initializeCryptoCheckout() {
    if (loading || !canContinue) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError("");
    setPollError("");
    setPaymentStatus("awaiting_payment");
    setPaymentData(null);
    setIsConfirmed(false);
    try {
      const response = await fetch("/api/webhooks/breet/get-address", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ causeId, donorId, amount }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (
        !response.ok ||
        !result.success ||
        typeof result.address !== "string" ||
        !result.address ||
        typeof result.checkoutToken !== "string"
      ) {
        throw new Error(
          typeof result.error === "string"
            ? result.error
            : "Crypto checkout could not be prepared. Please try again.",
        );
      }
      if (!controller.signal.aborted) {
        setPaymentData({
          address: result.address,
          checkoutToken: result.checkoutToken,
        });
        if (result.quote) setQuote(result.quote);
      }
    } catch (err) {
      if (!controller.signal.aborted)
        setError(
          err instanceof Error
            ? err.message
            : "Crypto checkout could not be prepared.",
        );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    if (!isOpen || !paymentData || isConfirmed) return;
    const controller = new AbortController();
    const { checkoutToken } = paymentData;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch(
          `/api/webhooks/breet?checkStatus=true&causeId=${encodeURIComponent(causeId)}`,
          {
            headers: { "x-breet-checkout": checkoutToken },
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
  }, [isOpen, paymentData, isConfirmed, causeId, router]);

  function handleClose() {
    requestRef.current?.abort();
    if (copyTimer.current) clearTimeout(copyTimer.current);
    setIsOpen(false);
    setQuote(null);
    setReceipt(null);
    setLoading(false);
    setIsConfirmed(false);
    setPaymentData(null);
    setCopied(false);
    setError("");
    setPollError("");
    setPaymentStatus("awaiting_payment");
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

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (open) {
          setIsOpen(true);
        } else handleClose();
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={triggerClassName ? "surface" : "ink"}
          className={
            triggerClassName ||
            "w-full gap-2 rounded-xl py-6 text-base font-semibold"
          }
        >
          <Wallet className="h-5 w-5 shrink-0" aria-hidden="true" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%_-_2rem)] overflow-y-auto rounded-3xl border-hairline bg-surface p-6 text-ink shadow-sheet sm:max-w-md sm:rounded-3xl">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="font-fraunces text-2xl font-medium leading-tight text-ink">
            {isConfirmed ? "Donation received" : "Donate with USDT"}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-ink/70">
            {isConfirmed
              ? "Thank you for supporting this campaign."
              : "Send USDT using the Solana network."}
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div
            className="flex flex-col items-center gap-3 py-10 text-center"
            role="status"
          >
            <Loader2
              className="h-7 w-7 animate-spin text-gold motion-reduce:animate-none"
              aria-hidden="true"
            />
            <P className="text-sm text-ink/70">
              Preparing your payment address…
            </P>
          </div>
        ) : isConfirmed ? (
          <div
            className="flex flex-col items-center gap-4 py-5 text-center"
            role="status"
          >
            <CheckCircle2
              className="h-12 w-12 text-forest"
              aria-hidden="true"
            />
            <P className="text-sm text-ink/70">
              Your crypto donation has been recorded. Bank settlement is handled
              separately by our payment provider.
            </P>
            {receipt && (
              <div className="w-full space-y-2 rounded-xl border border-hairline p-4 text-left text-sm">
                <P>Received: {receipt.amount} USDT</P>
                <P>
                  Gross converted value:{" "}
                  {naira(Number(receipt.amountUsd) * Number(receipt.rate))}
                </P>
                <P>
                  Breet fee:{" "}
                  {receipt.feeUsd === null
                    ? "Not yet reported"
                    : `$${receipt.feeUsd}`}
                </P>
                <P>
                  Resolution fee:{" "}
                  {receipt.flagFeeUsd === null
                    ? "Not reported"
                    : `$${receipt.flagFeeUsd}`}
                </P>
                <P>
                  Reported markup:{" "}
                  {receipt.markupPercent === null
                    ? "Not yet reported"
                    : `${receipt.markupPercent}%`}
                </P>
                <P className="break-all text-xs">
                  Trade reference: {receipt.reference}
                </P>
                {(receipt.belowMinimum ||
                  receipt.amountMatch === "underpaid" ||
                  receipt.amountMatch === "overpaid") && (
                  <P className="text-rust">
                    The received amount differs from the requested amount or
                    minimum. The actual verified deposit has been recorded.
                    Contact support before sending more funds.
                  </P>
                )}
              </div>
            )}
            <Button variant="ink" onClick={handleClose} className="w-full">
              Close
            </Button>
          </div>
        ) : paymentData ? (
          <div className="flex flex-col gap-4">
            <div className="mx-auto flex flex-col items-center gap-3">
              <div className="rounded-2xl border border-hairline bg-surface p-4">
                <QRCode
                  value={paymentData.address}
                  size={168}
                  title="USDT Solana deposit address"
                />
              </div>
              <Badge variant="blue">USDT · Solana (SPL)</Badge>
            </div>
            {quote && (
              <P className="text-sm text-ink/70">
                Requested amount: {quote.amount} USDT. Estimated organizer
                proceeds: {naira(quote.net)} before additional charges.
              </P>
            )}
            <P className="text-sm leading-relaxed text-ink/70">
              Send only USDT on Solana to this address. Breet converts eligible
              donations to naira for settlement to the organizer’s bank account.
            </P>
            <div className="space-y-1.5">
              <P className="text-sm font-medium">Deposit address</P>
              <div className="flex items-center gap-2 rounded-xl border border-hairline bg-bone p-3">
                <P className="min-w-0 flex-1 select-all break-all font-mono text-xs">
                  {paymentData.address}
                </P>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={copyAddressToClipboard}
                  aria-label={
                    copied ? "Address copied" : "Copy deposit address"
                  }
                  className="h-11 w-11 shrink-0"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-forest" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
            <CalloutBanner
              variant="blue"
              title="Note"
              description="RefreeG requires a minimum donation of 15 USDT to account for crypto processing and settlement costs."
              icon={
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              }
            />
            <CalloutBanner
              variant="gold"
              title={
                paymentStatus === "pending"
                  ? "Confirming payment"
                  : paymentStatus === "flagged"
                    ? "Payment under review"
                    : paymentStatus === "deleted"
                      ? "Payment unsuccessful"
                      : "Awaiting payment"
              }
              description={
                paymentStatus === "pending"
                  ? "Your transfer has been detected. We are waiting for confirmation."
                  : paymentStatus === "flagged"
                    ? "The payment provider is reviewing this deposit. Contact support before sending more funds."
                    : paymentStatus === "deleted"
                      ? "The payment was not completed. Contact support if your wallet was debited."
                      : "Once you send USDT, we will check for your transaction automatically."
              }
              icon={
                <Loader2
                  className="mt-0.5 h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              }
              role="status"
            />
            {pollError && (
              <div role="status">
                <P className="text-sm text-rust">{pollError}</P>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <label htmlFor="breet-amount" className="block text-sm font-medium">
              Donation amount (USDT)
            </label>
            <Input
              id="breet-amount"
              inputMode="decimal"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setQuote(null);
              }}
              className="w-full rounded-xl border border-hairline bg-surface p-3 text-ink"
            />
            <CalloutBanner
              variant="blue"
              title={`Minimum donation: ${CRYPTO_MINIMUM_USDT} USDT`}
              description="RefreeG requires a minimum donation of 15 USDT to account for crypto processing and settlement costs."
            />
            {quoteLoading ? (
              <div role="status">
                <P className="text-sm text-ink/70">
                  Retrieving conversion estimate…
                </P>
              </div>
            ) : quote ? (
              <div className="space-y-2 rounded-xl border border-hairline p-4 text-sm">
                <P>Indicative rate: {naira(quote.rate)} / USDT</P>
                <P>Gross value: {naira(quote.gross)}</P>
                <P>
                  RefreeG markup ({CRYPTO_MARKUP_PERCENT}%):{" "}
                  {naira(quote.markup)}
                </P>
                <P>
                  Breet fee ({CRYPTO_PROVIDER_PERCENT}%):{" "}
                  {naira(quote.providerFee)}
                </P>
                <P className="font-semibold">
                  Estimated proceeds: {naira(quote.net)}
                </P>
                <P className="text-xs text-ink/70">
                  Estimate only. Assumes both fees apply to the gross value.
                  Actual rate, deduction order and additional wallet or
                  settlement fees may differ. The estimate is refreshed when
                  preparing the address.
                </P>
              </div>
            ) : (
              <div role="status">
                <P className="text-sm text-ink/70">
                  {parseCryptoAmount(amount) === null
                    ? "Enter at least 15 USDT, up to six decimal places."
                    : "Conversion estimate unavailable. Change the amount or reopen the checkout to retry."}
                </P>
              </div>
            )}
            {error && (
              <CalloutBanner
                variant="rust"
                title="Checkout unavailable"
                description={error}
                role="alert"
              />
            )}
            <Button
              variant="ink"
              disabled={!canContinue}
              onClick={() => void initializeCryptoCheckout()}
              className="w-full"
            >
              Continue to payment
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
