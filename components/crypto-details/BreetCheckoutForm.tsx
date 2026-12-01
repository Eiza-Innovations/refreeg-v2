import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import { CalloutBanner } from "@/components/ui/callout-banner";
import {
  parseCryptoAmount,
  CRYPTO_MINIMUM_USDT,
} from "@/lib/payments/breet-estimate";
import { formatNaira } from "@/lib/receipts/receipt-check";
import { Button } from "@/components/ui/button";
import { P } from "@/components/marketing/Typography";
import type { BreetCheckoutFormProps } from "@/types/breet-checkout-types";

export function BreetCheckoutForm({
  amount,
  receiptEmail,
  showReceiptEmail,
  setFormFields,
  quote,
  quoteLoading,
  errors,
  error,
  canContinue,
  initializeCryptoCheckout,
}: BreetCheckoutFormProps) {
  const amountId = useId();
  const receiptEmailId = useId();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        initializeCryptoCheckout();
      }}
    >
      <Label htmlFor={amountId} className="block text-sm font-medium">
        Donation amount (USDT)
      </Label>
      <Input
        id={amountId}
        inputMode="decimal"
        value={amount}
        onChange={(event) => setFormFields("amount", event.target.value)}
        className="w-full rounded-xl border border-hairline bg-surface p-3 text-ink"
      />
      <CalloutBanner
        variant="blue"
        title={`Minimum donation: ${CRYPTO_MINIMUM_USDT} USDT`}
        description="The minimum accounts for crypto processing and settlement costs."
      />
      {quoteLoading ? (
        <div role="status">
          <P className="text-sm text-ink/70">Retrieving conversion estimate…</P>
        </div>
      ) : quote ? (
        <div className="space-y-2 rounded-xl border border-hairline p-4 text-sm">
          <P>
            Donation: {quote.amount} USDT ({formatNaira(quote.gross)})
          </P>
          <P>Estimated charges: {quote.charges.toFixed(6)} USDT</P>
          <P className="font-semibold">
            Total to send: {quote.total.toFixed(6)} USDT
          </P>
          <P className="text-xs text-ink/70">
            Charges are added to your payment to help protect the organizer’s
            proceeds. Rates and final bank payouts may vary. Your sending wallet
            may charge separately.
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
      <FieldError message={errors.amount} />
      {showReceiptEmail && (
        <div className="space-y-1.5">
          <Label htmlFor={receiptEmailId}>Receipt email (optional)</Label>
          <Input
            id={receiptEmailId}
            type="email"
            autoComplete="email"
            value={receiptEmail}
            onChange={(event) =>
              setFormFields("receiptEmail", event.target.value)
            }
          />
          <FieldError message={errors.receiptEmail} />
        </div>
      )}
      <FieldError message={error} />
      <Button
        variant="ink"
        disabled={!canContinue}
        type="submit"
        className="w-full"
      >
        Continue to payment
      </Button>
    </form>
  );
}
