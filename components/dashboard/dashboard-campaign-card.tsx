"use client";

import { useState } from "react";
import { DiscoverCard } from "@/components/discover/discover-card";
import { GiveModal } from "@/components/discover/give-modal";
import { PledgeModal } from "@/components/discover/pledge-modal";
import { causeToDiscoverItem } from "@/lib/causes/discover-helpers";
import type { Cause } from "@/types/cause-types";

export type DashboardCause = Cause & {
  profiles?: { full_name?: string | null; is_verified?: boolean };
};

interface DashboardCampaignCardProps {
  cause: DashboardCause;
  giftCount: number;
  initialBookmarked?: boolean;
}

/** Discover's campaign card, so both pages show campaigns the same way. */
export function DashboardCampaignCard({
  cause,
  giftCount,
  initialBookmarked,
}: DashboardCampaignCardProps) {
  const [giveOpen, setGiveOpen] = useState(false);
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const item = { ...causeToDiscoverItem(cause), giftCount };

  return (
    <>
      <DiscoverCard
        item={item}
        view="grid"
        initialBookmarked={initialBookmarked}
        onGiveClick={() => setGiveOpen(true)}
        onPledgeClick={() => setPledgeOpen(true)}
        onSignClick={() => {}}
      />
      <GiveModal
        causeId={cause.id}
        open={giveOpen}
        onOpenChange={setGiveOpen}
      />
      <PledgeModal
        causeId={cause.id}
        causeTitle={cause.title}
        daysActive={item.daysLeft || null}
        open={pledgeOpen}
        onOpenChange={setPledgeOpen}
      />
    </>
  );
}
