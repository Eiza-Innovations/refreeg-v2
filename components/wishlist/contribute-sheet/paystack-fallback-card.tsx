"use client";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/layout/Icons";
import type { PaymentProvider } from "@/lib/wishlist/contribute-helpers";

export function PaystackFallbackCard({
  busy,
  onSwitchProvider,
  onRetry,
}: {
  busy: boolean;
  onSwitchProvider: (provider: PaymentProvider) => void;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="mt-5 rounded-2xl border border-hairline bg-bone p-4"
    >
      <p className="text-sm font-semibold text-ink">
        Paystack is unavailable right now
      </p>
      <p className="mt-1 text-[13px] leading-5 text-ink/55">
        Your gift is safe — finish this payment with our backup provider,
        Flutterwave, or try Paystack again in a moment.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="ink"
          size="sm"
          disabled={busy}
          onClick={() => onSwitchProvider("flutterwave")}
        >
          {busy ? (
            <>
              <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
              Opening payment…
            </>
          ) : (
            "Continue with Flutterwave"
          )}
        </Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={onRetry}>
          Try Paystack again
        </Button>
      </div>
    </div>
  );
}
