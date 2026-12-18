"use client";

import { Small, Strong } from "@/components/marketing/Typography";
import { formatCoins } from "@/lib/rewards/eiza-supply-math";
import type { EizaSupplyPreview } from "@/types/eiza-supply-types";

export function SupplyPreview({ preview }: { preview: EizaSupplyPreview }) {
  const rows = [
    { label: "Total supply now", value: preview.totalNow },
    { label: "Total supply after", value: preview.totalAfter },
    { label: "Remaining under cap", value: preview.remainingUnderCap },
  ];

  return (
    <dl className="space-y-1.5 rounded-xl bg-bone px-4 py-3">
      {rows.map((row) => (
        <div key={row.label} className="flex items-center justify-between">
          <dt>
            <Small>{row.label}</Small>
          </dt>
          <dd>
            <Strong className="text-sm tabular-nums">
              {formatCoins(row.value)}
            </Strong>
          </dd>
        </div>
      ))}
      {preview.error && (
        <Small className="block pt-1 text-rust">{preview.error}</Small>
      )}
    </dl>
  );
}
