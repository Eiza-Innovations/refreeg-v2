"use client";

import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Heading, P, Small, Span } from "@/components/marketing/Typography";
import { BookmarkButton } from "@/components/saved/BookmarkButton";
import {
  CHIP,
  giftsLabel,
  hrefFor,
  statusChip,
  stop,
} from "@/lib/causes/discover-card-helpers";
import { formatNairaShort } from "@/lib/causes/discover-summary";
import { getMediaUrl, isProxyMediaUrl } from "@/lib/s3/media";
import { cn } from "@/lib/utils";
import type { DiscoverCardProps } from "@/types/discover-types";

export function ListRow(props: DiscoverCardProps) {
  const { item, initialBookmarked } = props;
  const imageUrl = getMediaUrl(item.image) || "/icons/placeholder.svg";
  const chip = statusChip(item, "soft");
  const isCampaign = item.type === "campaign";
  const toGo = Math.max(item.goal - item.raised, 0);
  const meta = isCampaign
    ? [
        item.orgName,
        item.verified && "Verified NGO",
        giftsLabel(item),
        item.daysLeft != null && `${item.daysLeft} days left`,
      ]
    : [item.orgName, "Petition"];

  return (
    <Link
      href={hrefFor(item)}
      className="group flex items-center gap-4 rounded-2xl bg-surface p-3.5 transition-shadow hover:shadow-md"
    >
      <div className="relative h-[78px] w-[104px] shrink-0 overflow-hidden rounded-xl bg-cream-muted">
        <Image
          src={imageUrl}
          alt=""
          fill
          sizes="104px"
          className="object-cover"
          unoptimized={isProxyMediaUrl(imageUrl)}
        />
        <BookmarkButton
          itemId={item.id}
          itemType={isCampaign ? "cause" : "petition"}
          initialSaved={initialBookmarked ?? false}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <Heading as="h2" className="truncate text-xl">
            {item.title}
          </Heading>
          {chip && (
            <Span className={cn(CHIP, chip.className)}>{chip.label}</Span>
          )}
        </div>
        <Small className="mt-1 block truncate text-ink/60">
          {meta.filter(Boolean).join(" · ")}
        </Small>
        <Progress
          value={item.percent}
          aria-label={`${item.percent}% ${isCampaign ? "funded" : "of signature goal"}`}
          indicatorVariant={isCampaign ? "cyan" : "default"}
          indicatorClassName={isCampaign ? undefined : "bg-ink"}
          className="mt-2.5 h-1.5 max-w-[440px] bg-cream-muted"
        />
      </div>

      <div className="hidden shrink-0 flex-col items-end gap-3 sm:flex">
        <P className="text-sm md:text-sm font-semibold text-ink">
          {isCampaign
            ? `${formatNairaShort(toGo)} to go`
            : `${item.raised.toLocaleString()} of ${item.goal.toLocaleString()} signed`}
        </P>
        {isCampaign ? (
          item.paused ? (
            <Button variant="outline" disabled className="h-10 rounded-xl">
              Paused
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="h-10 rounded-xl border-hairline bg-surface px-4 text-sm font-semibold text-ink hover:bg-bone"
                onClick={stop(props.onPledgeClick)}
              >
                Pledge
              </Button>
              <Button
                variant="ink"
                className="h-10 rounded-xl px-4 text-sm font-semibold"
                onClick={stop(props.onGiveClick)}
              >
                Give now
              </Button>
            </div>
          )
        ) : (
          <Button
            variant="ink"
            className="h-10 rounded-xl px-4 text-sm font-semibold"
            onClick={stop(() => props.onSignClick?.())}
          >
            Sign
          </Button>
        )}
      </div>
    </Link>
  );
}
