"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  RotateCcw,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Heading, P, Span } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/format-date";
import { formatKobo } from "@/lib/money-wallet/amounts";
import { movementFilterOptions } from "@/lib/options/money-wallet.options";
import type {
  MovementFilter,
  WalletMovement,
  WalletMovementsProps,
} from "@/types/money-wallet-types";

const icons: Record<WalletMovement["type"], LucideIcon> = {
  donation: ArrowUp,
  release: ArrowUp,
  withdrawal: ArrowDown,
  reversal: RotateCcw,
  clawback: ArrowDown,
  restore: RotateCcw,
};

const isMoneyOut = (type: WalletMovement["type"]) =>
  type === "withdrawal" || type === "clawback";

export function WalletMovements({ movements }: WalletMovementsProps) {
  const [filter, setFilter] = useState<MovementFilter>("all");
  const visible = movements.filter(
    ({ type }) => filter === "all" || (filter === "out") === isMoneyOut(type),
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading size="panel">Every movement</Heading>
        <div className="flex gap-2">
          {movementFilterOptions.map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant={filter === option.value ? "ink" : "surface"}
              className="rounded-full"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-8 w-8 text-ink/40" />}
          title="Nothing here yet"
          description="Donations to your campaigns and your withdrawals show up here."
        />
      ) : (
        <Card variant="surface" className="divide-y divide-hairline px-4">
          {visible.map((movement) => {
            const Icon = icons[movement.type];
            const isOut = isMoneyOut(movement.type);

            return (
              <div key={movement.id} className="flex items-center gap-3 py-4">
                <div className="rounded-md bg-cream-muted p-2">
                  <Icon className="h-4 w-4 text-forest" />
                </div>
                <div className="min-w-0 flex-1">
                  <P className="truncate text-sm font-medium text-ink">
                    {movement.title}
                  </P>
                  <Span className="text-xs text-ink/60">
                    {formatDateTime(movement.createdAt)}
                  </Span>
                </div>
                <Span
                  className={`text-sm font-semibold ${isOut ? "text-ink" : "text-forest"}`}
                >
                  {isOut ? "−" : "+"}
                  {formatKobo(movement.amountKobo)}
                </Span>
              </div>
            );
          })}
        </Card>
      )}
    </section>
  );
}
