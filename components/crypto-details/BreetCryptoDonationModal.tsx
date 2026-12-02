"use client";

import { Loader2, Wallet } from "lucide-react";
import { Dialog, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog-content";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Small } from "@/components/marketing/Typography";
import { ContributeSheetHeader } from "@/components/wishlist/contribute-sheet/contribute-sheet-header";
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
        if (open) checkout.setIsOpen(true);
        else checkout.handleClose();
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
      <ResponsiveDialogContent
        hideClose
        className="max-h-[92vh] overflow-y-auto border-none bg-transparent p-0 shadow-none [scrollbar-width:none] sm:max-w-[452px] [&::-webkit-scrollbar]:hidden"
      >
        <DialogTitle className="sr-only">Give with USDT</DialogTitle>
        <div className="rounded-3xl bg-surface p-6 sm:p-7">
          <ContributeSheetHeader>
            <Eyebrow className="text-forest">Give with USDT</Eyebrow>
          </ContributeSheetHeader>
          {loading ? (
            <div
              className="flex flex-col items-center gap-3 py-10"
              role="status"
            >
              <Loader2
                className="h-6 w-6 animate-spin text-ink/60 motion-reduce:animate-none"
                aria-hidden="true"
              />
              <Small className="text-ink/55">Getting your address…</Small>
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
        </div>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
