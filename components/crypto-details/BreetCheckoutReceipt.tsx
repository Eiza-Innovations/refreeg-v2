import { CheckCircle2 } from "lucide-react";
import { formatNaira } from "@/components/giving/format";
import { Button } from "@/components/ui/button";
import { P, Small } from "@/components/marketing/Typography";
import { formatUsdt } from "@/lib/payments/breet-format";
import type { BreetCheckoutReceiptProps } from "@/types/breet-checkout-types";

export function BreetCheckoutReceipt({
  receipt,
  handleClose,
}: BreetCheckoutReceiptProps) {
  const mismatch =
    receipt?.belowMinimum ||
    receipt?.amountMatch === "underpaid" ||
    receipt?.amountMatch === "overpaid";

  return (
    <div role="status" className="text-center">
      <CheckCircle2
        className="mx-auto mt-6 h-12 w-12 text-forest"
        aria-hidden="true"
      />
      <P className="mt-3 font-fraunces text-2xl font-medium text-ink md:text-2xl">
        Donation received
      </P>
      {receipt && (
        <dl className="mt-5 space-y-3 text-left text-sm">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-ink/55">Received</dt>
            <dd className="font-semibold text-ink">
              {formatUsdt(receipt.amount)} USDT
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-ink/55">Value</dt>
            <dd className="text-ink">
              {formatNaira(Number(receipt.amountUsd) * Number(receipt.rate))}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-ink/55">Reference</dt>
            <dd className="min-w-0 break-all text-right font-mono text-xs text-ink">
              {receipt.reference}
            </dd>
          </div>
        </dl>
      )}
      {mismatch && (
        <Small className="mt-3 block text-rust">
          Amount differs from the quote. Contact support.
        </Small>
      )}
      <Button
        variant="ink"
        onClick={handleClose}
        className="mt-6 h-14 w-full rounded-2xl text-base font-semibold"
      >
        Close
      </Button>
    </div>
  );
}
