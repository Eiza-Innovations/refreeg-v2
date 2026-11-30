"use client";

import { cn } from "@/lib/utils";

type ProviderId = "paystack" | "flutterwave";

const OPTIONS: { id: ProviderId; name: string }[] = [
  { id: "paystack", name: "Paystack" },
  { id: "flutterwave", name: "Flutterwave" },
];

export function ProviderPicker({
  value,
  onChange,
  disabled,
}: {
  value: ProviderId;
  onChange: (provider: ProviderId) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mt-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
        Pay with
      </p>
      <div
        role="radiogroup"
        aria-label="Pay with"
        className="mt-2 grid grid-cols-2 gap-2.5"
      >
        {OPTIONS.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(option.id)}
              className={cn(
                "h-12 rounded-xl border text-sm font-semibold transition-colors disabled:opacity-50",
                selected
                  ? "border-ink bg-ink text-ink-foreground"
                  : "border-hairline bg-surface text-ink hover:border-ink/30",
              )}
            >
              {option.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
