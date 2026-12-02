import { useId } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { P, Small } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import {
  CRYPTO_MINIMUM_USDT,
  CRYPTO_PRESETS_USDT,
  parseCryptoAmount,
} from "@/lib/payments/breet-estimate";
import {
  cleanUsdtInput,
  displayUsdtInput,
  formatUsdt,
} from "@/lib/payments/breet-format";
import type { BreetCheckoutFormProps } from "@/types/breet-checkout-types";
import { BreetFeeSummary } from "./BreetFeeSummary";

const labelClass =
  "text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55";
const inputClass =
  "h-12 w-full rounded-xl border border-hairline bg-bone px-4 text-[15px] text-ink outline-none focus:border-ink/40";

export function BreetCheckoutForm({
  form,
  amount,
  showReceiptEmail,
  setFormFields,
  quote,
  quoteLoading,
  errors,
  error,
  canContinue,
  initializeCryptoCheckout,
}: BreetCheckoutFormProps) {
  const emailId = useId();
  const amountError = errors.amount ?? error;
  const label = parseCryptoAmount(amount)
    ? `Give ${formatUsdt(amount)} USDT`
    : "Give";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        initializeCryptoCheckout();
      }}
    >
      <P className={cn(labelClass, "md:text-[13px]")}>Amount</P>
      <div className="mt-3 grid grid-cols-4 gap-2.5">
        {[...CRYPTO_PRESETS_USDT, "other" as const].map((value) => (
          <Button
            key={value}
            type="button"
            variant="bare"
            size="bare"
            onClick={() => setFormFields("preset", value)}
            className={cn(
              "h-12 rounded-xl border text-[15px] font-semibold transition-colors",
              form.preset === value
                ? "border-ink bg-ink text-ink-foreground"
                : "border-hairline bg-surface text-ink hover:border-ink/30",
            )}
          >
            {value === "other" ? "Other" : value}
          </Button>
        ))}
      </div>
      {form.preset === "other" && (
        <input
          inputMode="decimal"
          autoFocus
          value={displayUsdtInput(form.other)}
          onChange={(event) =>
            setFormFields("other", cleanUsdtInput(event.target.value))
          }
          placeholder={`Min ${CRYPTO_MINIMUM_USDT} USDT`}
          aria-label="Amount in USDT"
          className={cn(inputClass, "mt-2.5")}
        />
      )}

      {showReceiptEmail && (
        <input
          id={emailId}
          type="email"
          autoComplete="email"
          value={form.receiptEmail}
          onChange={(event) =>
            setFormFields("receiptEmail", event.target.value)
          }
          placeholder="Email for your receipt (optional)"
          aria-label="Email for your receipt"
          className={cn(inputClass, "mt-5 h-11 text-sm")}
        />
      )}
      <FieldError message={errors.receiptEmail} />

      {quote ? (
        <BreetFeeSummary quote={quote} />
      ) : (
        quoteLoading && (
          <div role="status">
            <Small className="mt-5 block text-ink/55">Getting fees…</Small>
          </div>
        )
      )}

      {amountError && (
        <div role="alert">
          <P className="mt-4 font-medium text-rust md:text-sm">{amountError}</P>
        </div>
      )}

      <Button
        variant="ink"
        type="submit"
        disabled={!canContinue}
        className="mt-6 h-14 w-full rounded-2xl text-base font-semibold shadow-[0_10px_24px_-10px_hsl(var(--ink)/0.6)]"
      >
        {label}
      </Button>
    </form>
  );
}
