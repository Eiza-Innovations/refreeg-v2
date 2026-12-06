"use client";
import { Small } from "@/components/marketing/Typography";
import type { AppearanceOptionProps } from "@/types/profile-types";
import { Button } from "@/components/ui/button";
import { P, Span } from "@/components/marketing/Typography";

import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
export function AppearanceOption({
  selected,
  onSelect,
  title,
  description,
  disabled,
}: AppearanceOptionProps) {
  return (
    <Button
      variant="ghost"
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={cn(
        "flex h-auto w-full whitespace-normal items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-60",
        selected
          ? "border-azure bg-white"
          : "border-hairline bg-white hover:border-ink/25",
      )}
    >
      <div>
        <P className="md:text-sm text-sm font-semibold text-ink">{title}</P>
        <Small className="block mt-0.5 text-xs text-ink/55">
          {description}
        </Small>
      </div>
      <Span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
          selected
            ? "border-azure bg-azure text-azure-foreground"
            : "border-hairline bg-transparent",
        )}
      >
        {selected ? <Check className="h-3.5 w-3.5" /> : null}
      </Span>
    </Button>
  );
}
