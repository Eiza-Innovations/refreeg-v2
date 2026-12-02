"use client";

import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Icons } from "@/components/layout/Icons";
import { formatNaira } from "@/components/giving/format";
import type { InitializePaymentOutcome } from "@/types/payment-types";

import { BackToEditButton } from "./back-to-edit-button";
import { ContributeSheetHeader } from "./contribute-sheet-header";
import { PaystackFallbackCard } from "./paystack-fallback-card";

export function SplitPreviewPanel({
  itemName,
  targetItemId,
  amount,
  quote,
  busy,
  showFallback,
  onConfirm,
  onBack,
  onFallbackSwitch,
  onFallbackRetry,
}: {
  itemName: string;
  targetItemId: string;
  amount: number;
  quote: InitializePaymentOutcome["quote"];
  busy: boolean;
  showFallback: boolean;
  onConfirm: () => void;
  onBack: () => void;
  onFallbackSwitch: (provider: "paystack" | "flutterwave") => void;
  onFallbackRetry: () => void;
}) {
  return (
    <div className="rounded-3xl bg-surface p-6 sm:p-7">
      <ContributeSheetHeader>
        <Eyebrow className="text-forest">Share your gift</Eyebrow>
      </ContributeSheetHeader>

      <div className="mt-5">
        <p className="font-fraunces text-2xl leading-snug text-ink">
          “{itemName}” can&apos;t take all of {formatNaira(amount)} right now
        </p>
        <p className="mt-2 text-sm leading-6 text-ink/70">
          Someone else may have funded it while you were paying. Your whole gift
          stays on this wishlist — here is how it would be shared. Nothing is
          charged until you confirm.
        </p>
      </div>

      <ul className="mt-5 space-y-2.5">
        {quote.parts.map((part) => (
          <li
            key={part.itemId}
            className="flex items-baseline justify-between gap-3 rounded-2xl border border-hairline px-4 py-3"
          >
            <span className="min-w-0 text-sm text-ink">
              {part.itemId === targetItemId ? "Finish " : "Give toward "}
              <span className="font-semibold">{part.itemName}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-forest">
              {formatNaira(part.amount)}
            </span>
          </li>
        ))}
      </ul>

      {quote.residue > 0 && (
        <p className="mt-3 text-sm text-rust" role="alert">
          This wishlist can only take {formatNaira(quote.capacity)} more right
          now. Nothing will be charged.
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
          `Confirm split & pay ${formatNaira(amount)}`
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
