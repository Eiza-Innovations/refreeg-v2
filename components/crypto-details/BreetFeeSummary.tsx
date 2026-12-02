import { formatNaira } from "@/components/giving/format";
import { formatUsdt } from "@/lib/payments/breet-format";
import type { BreetFeeSummaryProps } from "@/types/breet-checkout-types";

export function BreetFeeSummary({ quote }: BreetFeeSummaryProps) {
  return (
    <dl className="mt-5 space-y-3 text-sm">
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-ink/55">Donation</dt>
        <dd className="font-semibold text-ink">
          {formatUsdt(quote.amount)} USDT
          <span className="ml-1.5 font-normal text-ink/55">
            ≈ {formatNaira(quote.gross)}
          </span>
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-ink/55">Fees</dt>
        <dd className="text-ink">{formatUsdt(quote.charges)} USDT</dd>
      </div>
      <div className="flex items-baseline justify-between gap-4 border-t border-hairline pt-3">
        <dt className="text-ink/55">You send</dt>
        <dd className="font-fraunces text-xl font-medium text-ink">
          {formatUsdt(quote.total)} USDT
        </dd>
      </div>
    </dl>
  );
}
