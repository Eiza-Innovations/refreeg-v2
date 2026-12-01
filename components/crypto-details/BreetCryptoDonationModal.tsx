"use client";

import { useEffect, useRef, useState } from "react";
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

export function BreetCryptoDonationModal({
  causeId,
  donorId,
  triggerClassName,
  triggerLabel = "Donate with Crypto (USDT)",
}: BreetCryptoDonationModalProps) {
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

  async function initializeCryptoCheckout() {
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
        body: JSON.stringify({ causeId, donorId }),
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
      if (!controller.signal.aborted)
        setPaymentData({
          address: result.address,
          checkoutToken: result.checkoutToken,
        });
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
          void initializeCryptoCheckout();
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
            <CalloutBanner
              variant="rust"
              title="Checkout unavailable"
              description={error || "Crypto checkout could not be prepared."}
              role="alert"
            />
            <Button
              variant="ink"
              onClick={() => void initializeCryptoCheckout()}
              className="w-full"
            >
              Try again
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
