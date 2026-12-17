"use client";

import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { largeFieldClass } from "@/components/ui/field-styles";
import { formatThousands } from "@/lib/format-number-input";
import { cn } from "@/lib/utils";
import type { SupplyAmountInputProps } from "@/types/eiza-supply-types";

/** Whole-coin amount; shown with commas, stored as digits. */
export function SupplyAmountInput({
  value,
  error,
  onChange,
}: SupplyAmountInputProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor="supply-amount">Amount</Label>
      <div className="relative">
        <Input
          id="supply-amount"
          value={formatThousands(value)}
          inputMode="numeric"
          placeholder="0"
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, "").replace(/^0+/, ""))
          }
          className={cn(largeFieldClass, "pr-10 tabular-nums")}
        />
        <span
          aria-hidden
          className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-gold"
        />
      </div>
      <FieldError message={error} />
    </div>
  );
}
