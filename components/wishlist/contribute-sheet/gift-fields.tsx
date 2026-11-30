"use client";

import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { CONTRIBUTE_LABEL_CLASS } from "@/lib/wishlist/contribute-helpers";

export function AnonymousToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="mt-5 flex items-start justify-between gap-4 rounded-2xl border border-hairline p-3.5">
      <div>
        <p className="text-sm font-semibold text-ink">Give anonymously</p>
        <p className="mt-0.5 text-[13px] leading-5 text-ink/55">
          Hide your name publicly.
        </p>
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        aria-label="Give anonymously"
      />
    </div>
  );
}

export function GiftMessageField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <>
      <label
        htmlFor="gift-message"
        className={cn(CONTRIBUTE_LABEL_CLASS, "mt-5 block")}
      >
        Message <span className="normal-case text-ink/40">(optional)</span>
      </label>
      <textarea
        id="gift-message"
        value={value}
        maxLength={280}
        rows={2}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Say something to the person you're gifting."
        className="mt-2 w-full rounded-xl border border-hairline bg-bone px-4 py-3 text-sm text-ink outline-none focus:border-ink/40"
      />
      {error && (
        <p className="mt-2 text-sm font-medium text-rust" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
