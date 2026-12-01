import QRCode from "react-qr-code";
import { Badge } from "@/components/ui/badge";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { P } from "@/components/marketing/Typography";
import type { BreetCheckoutPaymentDetailsProps } from "@/types/breet-checkout-types";

const paymentMessages: Record<string, { title: string; description: string }> =
  {
    awaiting_payment: {
      title: "Awaiting payment",
      description:
        "Once you send USDT, we will check for your transaction automatically.",
    },
    pending: {
      title: "Confirming payment",
      description:
        "Your transfer has been detected. We are waiting for confirmation.",
    },
    flagged: {
      title: "Payment under review",
      description:
        "The payment provider is reviewing this deposit. Contact support before sending more funds.",
    },
    deleted: {
      title: "Payment unsuccessful",
      description:
        "The payment was not completed. Contact support if your wallet was debited.",
    },
  };

export function BreetCheckoutPaymentDetails({
  address,
  quote,
  copied,
  copyAddressToClipboard,
  paymentStatus,
  pollError,
}: BreetCheckoutPaymentDetailsProps) {
  const status =
    paymentMessages[paymentStatus] ?? paymentMessages.awaiting_payment;
  const isSandbox = quote?.environment === "sandbox";

  return (
    <div className="flex flex-col gap-4">
      <div className="mx-auto flex flex-col items-center gap-3">
        <div className="rounded-2xl border border-hairline bg-surface p-4">
          <QRCode
            value={address}
            size={168}
            title="USDT Solana deposit address"
          />
        </div>
        <Badge variant="blue">
          USDT · {isSandbox ? "Solana Testnet" : "Solana (SPL)"}
        </Badge>
      </div>
      {quote && (
        <div className="space-y-1 rounded-xl border border-hairline p-3 text-sm">
          <P>Donation: {quote.amount} USDT</P>
          <P>Estimated charges: {quote.charges.toFixed(6)} USDT</P>
          <P className="font-semibold">
            Send exactly {quote.total.toFixed(6)} USDT
          </P>
        </div>
      )}
      <P className="text-sm leading-relaxed text-ink/70">
        {isSandbox
          ? "Sandbox only. Do not send real cryptocurrency to this address."
          : "Send only USDT on Solana to this address. Your sending wallet may charge a separate network fee."}
      </P>
      <div className="space-y-1.5">
        <P className="text-sm font-medium">Deposit address</P>
        <div className="flex items-center gap-2 rounded-xl border border-hairline bg-bone p-3">
          <P className="min-w-0 flex-1 select-all break-all font-mono text-xs">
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
      <CalloutBanner
        variant="gold"
        title={status.title}
        description={status.description}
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
  );
}
