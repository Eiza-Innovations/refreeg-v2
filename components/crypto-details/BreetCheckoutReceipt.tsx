import { CheckCircle2 } from "lucide-react";
import { formatNaira } from "@/lib/receipts/receipt-check";
import { Button } from "@/components/ui/button";
import { P } from "@/components/marketing/Typography";
import type { BreetCheckoutReceiptProps } from "@/types/breet-checkout-types";

export function BreetCheckoutReceipt({
  receipt,
  handleClose,
}: BreetCheckoutReceiptProps) {
  return (
    <div
      className="flex flex-col items-center gap-4 py-5 text-center"
      role="status"
    >
      <CheckCircle2 className="h-12 w-12 text-forest" aria-hidden="true" />
      <P className="text-sm text-ink/70">
        Your donation has been recorded. Thank you for giving.
      </P>
      {receipt && (
        <div className="w-full space-y-2 rounded-xl border border-hairline p-4 text-left text-sm">
          <P>Received: {receipt.amount} USDT</P>
          <P>
            Approximate payment value:{" "}
            {formatNaira(Number(receipt.amountUsd) * Number(receipt.rate))}
          </P>
          <P className="break-all text-xs">
            Trade reference: {receipt.reference}
          </P>
          {(receipt.belowMinimum ||
            receipt.amountMatch === "underpaid" ||
            receipt.amountMatch === "overpaid") && (
            <P className="text-rust">
              The received amount differs from the total requested or is below
              the minimum. The actual verified deposit has been recorded.
              Contact support before sending more funds.
            </P>
          )}
        </div>
      )}
      <Button variant="ink" onClick={handleClose} className="w-full">
        Close
      </Button>
    </div>
  );
}
