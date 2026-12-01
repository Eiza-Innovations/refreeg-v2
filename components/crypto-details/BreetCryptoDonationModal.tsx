"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Wallet } from "lucide-react";
import { P } from "@/components/marketing/Typography";
import { useBreetCheckout } from "@/hooks/use-breet-checkout";
import type { BreetCryptoDonationModalProps } from "@/types/breet-checkout-types";
import { BreetCheckoutForm } from "./BreetCheckoutForm";
import { BreetCheckoutPaymentDetails } from "./BreetCheckoutPaymentDetails";
import { BreetCheckoutReceipt } from "./BreetCheckoutReceipt";

export function BreetCryptoDonationModal({
  causeId,
  donorId,
  triggerClassName,
  triggerLabel = "Donate with Crypto (USDT)",
}: BreetCryptoDonationModalProps) {
  const checkout = useBreetCheckout({ causeId, donorId });
  const { isOpen, isConfirmed, loading, paymentData } = checkout;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (open) {
          checkout.setIsOpen(true);
        } else checkout.handleClose();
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
          <BreetCheckoutReceipt
            receipt={checkout.receipt}
            handleClose={checkout.handleClose}
          />
        ) : paymentData ? (
          <BreetCheckoutPaymentDetails
            {...checkout}
            address={paymentData.address}
          />
        ) : (
          <BreetCheckoutForm {...checkout} />
        )}
      </DialogContent>
    </Dialog>
  );
}
