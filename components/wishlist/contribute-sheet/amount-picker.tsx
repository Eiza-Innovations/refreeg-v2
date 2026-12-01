"use client";

import { cn } from "@/lib/utils";
import { formatThousands } from "@/lib/format-number-input";
import { WISHLIST_CONTRIBUTION_MIN } from "@/lib/schemas/wishlist.schema";
import {
  CONTRIBUTE_LABEL_CLASS,
  CONTRIBUTE_PRESETS,
  formatPresetLabel,
  type OverfundState,
} from "@/lib/wishlist/contribute-helpers";

export function AmountPicker({
  preset,
  other,
  remaining,
  overfund,
  amountError,
  onPreset,
  onOther,
}: {
  preset: number | "other";
  other: string;
  remaining: number;
  overfund: OverfundState;
  amountError?: string;
  onPreset: (value: number | "other") => void;
  onOther: (value: string) => void;
}) {
  const { itemAlreadyFunded, capMessage } = overfund;

  return (
    <>
      <p className={cn(CONTRIBUTE_LABEL_CLASS, "mt-5")}>Amount</p>
      <div
        className="mt-3 grid grid-cols-5 gap-2"
        role="radiogroup"
        aria-label="Choose an amount"
      >
        {[...CONTRIBUTE_PRESETS, "other" as const].map((value) => {
          const over =
            itemAlreadyFunded || (value !== "other" && value > remaining);
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={preset === value}
              disabled={over}
              onClick={() => onPreset(value)}
              className={cn(
                "h-11 rounded-xl border text-[13px] font-semibold transition-colors",
                preset === value
                  ? "border-ink bg-ink text-ink-foreground"
                  : "border-hairline bg-surface text-ink hover:border-ink/30",
                "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-hairline",
              )}
            >
              {formatPresetLabel(value)}
            </button>
          );
        })}
      </div>

      {remaining > 0 &&
        remaining < WISHLIST_CONTRIBUTION_MIN &&
        !capMessage && (
          <p className="mt-2 text-[13px] leading-5 text-ink/55">
            Only ₦{remaining.toLocaleString()} of this goal is left, smaller
            than the ₦{WISHLIST_CONTRIBUTION_MIN} minimum, so this item
            can&apos;t take another gift.
          </p>
        )}

      {preset === "other" && (
        <input
          type="text"
          inputMode="decimal"
          disabled={itemAlreadyFunded}
          autoFocus
          value={formatThousands(other, true)}
          onChange={(e) => onOther(e.target.value.replaceAll(",", ""))}
          placeholder="Amount in naira"
          aria-label="Amount in naira"
          className="mt-2.5 h-12 w-full rounded-xl border border-hairline bg-bone px-4 text-[15px] text-ink outline-none focus:border-ink/40 disabled:cursor-not-allowed disabled:opacity-50"
        />
      )}

      {amountError && (
        <p className="mt-2 text-sm font-medium text-rust" role="alert">
          {amountError}
        </p>
      )}
      {capMessage && !amountError && (
        <p className="mt-2 text-sm font-medium text-rust" role="alert">
          {capMessage}
        </p>
      )}
    </>
  );
}
