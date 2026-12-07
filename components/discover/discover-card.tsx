"use client";

import { PetitionCard } from "@/components/petitions/PetitionCard";
import { CampaignGridCard } from "@/components/discover/discover-campaign-grid-card";
import { ListRow } from "@/components/discover/discover-list-row";
import type { DiscoverCardProps } from "@/types/discover-types";

export function DiscoverCard(props: DiscoverCardProps) {
  if (props.view === "list") return <ListRow {...props} />;
  const { item } = props;
  if (item.type === "campaign") return <CampaignGridCard {...props} />;
  return (
    <PetitionCard
      id={item.id}
      title={item.title}
      percent={item.percent}
      signatures={item.raised}
      goal={item.goal}
      initialBookmarked={props.initialBookmarked}
      onSignClick={props.onSignClick}
    />
  );
}
