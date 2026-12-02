import QRCode from "react-qr-code";
import { Check, Copy, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { P } from "@/components/marketing/Typography";
import { breetPaymentStatusOptions } from "@/lib/options/breet.options";
import { optionLabel } from "@/lib/options/option-label";
import type { BreetCheckoutPaymentDetailsProps } from "@/types/breet-checkout-types";
import { BreetFeeSummary } from "./BreetFeeSummary";

export function BreetCheckoutPaymentDetails({
  address,
  quote,
  copied,
  copyAddressToClipboard,
  paymentStatus,
  pollError,
}: BreetCheckoutPaymentDetailsProps) {
  const isSandbox = quote?.environment === "sandbox";
  const failed = paymentStatus === "deleted" || paymentStatus === "flagged";

  return (
    <div>
      <div
        role="status"
        className={`mt-5 flex items-center justify-center rounded-xl border border-hairline bg-bone p-3 gap-2 text-sm font-medium ${failed ? "text-rust" : "text-ink/70"}`}
      >
        {!failed && (
          <Loader2
            className="h-4 w-4 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        )}
        {optionLabel(breetPaymentStatusOptions, paymentStatus)}
      </div>
      {pollError && (
        <div role="status">
          <P className="mt-2 text-center text-sm text-rust md:text-sm">
            {pollError}
          </P>
        </div>
      )}
      <div className="mt-5 flex flex-col items-center gap-3">
        <div className="w-44 max-w-full rounded-2xl border border-hairline bg-white p-3 sm:w-48">
          <QRCode
            value={address}
            size={168}
            style={{ height: "auto", width: "100%" }}
            title="USDT Solana deposit address"
          />
        </div>
        <Badge variant="blue">
          USDT · {isSandbox ? "Solana Testnet" : "Solana"}
        </Badge>
      </div>

      {quote && <BreetFeeSummary quote={quote} />}

      <div className="mt-5 flex items-center gap-2 rounded-xl border border-hairline bg-bone p-3">
        <P className="min-w-0 flex-1 select-all break-all font-mono text-xs md:text-xs">
          {address}
        </P>
        <Button
          size="icon"
          variant="ghost"
          onClick={copyAddressToClipboard}
          aria-label={copied ? "Address copied" : "Copy deposit address"}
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
  );
}
