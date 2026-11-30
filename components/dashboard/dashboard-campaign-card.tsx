"use client";

import { useState } from "react";
import { DiscoverCard } from "@/components/discover/discover-card";
import { GiveModal } from "@/components/discover/give-modal";
import { PledgeModal } from "@/components/discover/pledge-modal";
import { causeToDiscoverItem } from "@/lib/causes/discover-helpers";
import type { DashboardCampaignCardProps } from "@/types/cause-types";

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
