"use client";

import { Button } from "@/components/ui/button";
import { stop } from "@/lib/causes/discover-card-helpers";
import { cn } from "@/lib/utils";
import type { DiscoverCardProps } from "@/types/discover-types";

export function CampaignActions({
  item,
  onGiveClick,
  onPledgeClick,
  className,
}: Pick<DiscoverCardProps, "item" | "onGiveClick" | "onPledgeClick"> & {
  className?: string;
}) {
  if (item.paused) {
    return (
      <div className={className}>
        <Button variant="outline" disabled className="h-10 w-full rounded-xl">
          Paused
        </Button>
      </div>
    );
  }
  return (
    <div className={cn("flex gap-2", className)}>
      <Button
        variant="ink"
        className="h-10 flex-1 rounded-xl text-sm font-semibold"
        onClick={stop(onGiveClick)}
      >
        Give now
      </Button>
      <Button
        variant="outline"
        className="h-10 rounded-xl border-hairline bg-surface px-5 text-sm font-semibold text-ink hover:bg-bone"
        onClick={stop(onPledgeClick)}
      >
        Pledge
      </Button>
    </div>
  );
}
