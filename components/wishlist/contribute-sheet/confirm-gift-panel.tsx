"use client";

import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Icons } from "@/components/layout/Icons";
import { formatNaira } from "@/components/giving/format";
import type {
  ContributeFormState,
  OverfundState,
} from "@/lib/wishlist/contribute-helpers";

import { BackToEditButton } from "./back-to-edit-button";
import { ContributeSheetHeader } from "./contribute-sheet-header";
import { PaystackFallbackCard } from "./paystack-fallback-card";

export function ConfirmGiftPanel({
  itemName,
  amount,
  serviceFee,
  providerFee,
  giverName,
  receiptEmail,
  form,
  overfund,
  busy,
  showFallback,
  onConfirm,
  onBack,
  onFallbackSwitch,
  onFallbackRetry,
}: {
  itemName: string;
  amount: number;
  serviceFee: number;
  providerFee: number;
  giverName: string;
  receiptEmail?: string;
  form: ContributeFormState;
  overfund: OverfundState;
  busy: boolean;
  showFallback: boolean;
  onConfirm: () => void;
  onBack: () => void;
  onFallbackSwitch: (provider: "paystack" | "flutterwave") => void;
  onFallbackRetry: () => void;
}) {
  const message = form.message.trim();
  const providerName =
    form.provider === "paystack" ? "Paystack" : "Flutterwave";
  return (
    <div className="rounded-3xl bg-surface p-6 sm:p-7">
      <ContributeSheetHeader>
        <Eyebrow className="text-forest">Confirm your gift</Eyebrow>
      </ContributeSheetHeader>

      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink/55">Gift</dt>
          <dd className="font-semibold text-ink">{itemName}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink/55">Amount</dt>
          <dd className="font-semibold text-ink">{formatNaira(amount)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink/55">RefreeG service fee</dt>
          <dd className="text-ink">{formatNaira(serviceFee)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink/55">{providerName} Processing Fee</dt>
          <dd className="text-ink">{formatNaira(providerFee)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-hairline pt-3">
          <dt className="text-ink/55">You pay</dt>
          <dd className="font-fraunces text-xl font-medium text-ink">
            {formatNaira(amount + serviceFee + providerFee)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink/55">From</dt>
          <dd className="text-ink">{giverName}</dd>
        </div>
        {receiptEmail && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="shrink-0 text-ink/55">Receipt email</dt>
            <dd className="min-w-0 break-all text-right text-ink">
              {receiptEmail}
            </dd>
          </div>
        )}
        {message && (
          <div className="flex items-start justify-between gap-4">
            <dt className="shrink-0 text-ink/55">Note</dt>
            <dd className="text-right italic text-ink">“{message}”</dd>
          </div>
        )}
      </dl>

      {overfund.splitNotice && (
        <p className="mt-3 text-sm leading-5 text-ink/70" role="note">
          {overfund.splitNotice}
        </p>
      )}

      <Button
        variant="lime"
        onClick={onConfirm}
        disabled={busy}
        aria-busy={busy}
        className="mt-6 h-14 w-full rounded-2xl text-base font-semibold text-ink shadow-[0_10px_24px_-10px_hsl(var(--forest)/0.6)]"
      >
        {busy ? (
          <>
            <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
            Opening payment…
          </>
        ) : (
          `Give ${formatNaira(amount)}`
        )}
      </Button>

      {showFallback && (
        <PaystackFallbackCard
          busy={busy}
          onSwitchProvider={onFallbackSwitch}
          onRetry={onFallbackRetry}
        />
      )}

      <BackToEditButton busy={busy} onBack={onBack} />
    </div>
  );
}
