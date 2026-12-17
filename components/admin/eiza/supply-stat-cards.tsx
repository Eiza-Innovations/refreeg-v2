"use client";

import { Small, Strong } from "@/components/marketing/Typography";
import { Panel } from "@/components/admin/workspace/panel";
import { formatCoins as coins } from "@/lib/rewards/eiza-supply-math";
import type { EizaSupplyOverview } from "@/types/eiza-supply-types";

export function SupplyStatCards({
  overview,
}: {
  overview: EizaSupplyOverview;
}) {
  const cards = [
    {
      label: "Total supply",
      value: overview.totalSupply,
      note: `Cap ${coins(overview.cap)}`,
    },
    {
      label: "In circulation",
      value: overview.inCirculation,
      note: `Held by ${coins(overview.holders)} users`,
    },
    { label: "Treasury", value: overview.treasury, note: "Unissued rewards" },
    {
      label: "Burned to date",
      value: overview.burnedToDate,
      note: "Since launch",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <Panel key={card.label}>
          <Small className="block">{card.label}</Small>
          <div className="mt-2 flex items-center gap-2">
            <span
              aria-hidden
              className="h-4 w-4 shrink-0 rounded-full bg-gold"
            />
            <Strong className="text-[27px] leading-none tracking-[-1px] tabular-nums">
              {coins(card.value)}
            </Strong>
          </div>
          <Small className="mt-2 block text-ink/50">{card.note}</Small>
        </Panel>
      ))}
    </div>
  );
}
