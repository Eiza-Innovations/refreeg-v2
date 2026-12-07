"use client";

import Link from "next/link";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Heading, Span } from "@/components/marketing/Typography";
import { BookmarkButton } from "@/components/saved/BookmarkButton";
import { CampaignActions } from "@/components/discover/discover-campaign-actions";
import { OrgAvatar } from "@/components/discover/discover-org-avatar";
import {
  CHIP,
  giftsLabel,
  hrefFor,
  statusChip,
} from "@/lib/causes/discover-card-helpers";
import { formatNairaShort } from "@/lib/causes/discover-summary";
import { getMediaUrl, isProxyMediaUrl } from "@/lib/s3/media";
import { cn } from "@/lib/utils";
import type { DiscoverCardProps } from "@/types/discover-types";

export function CampaignGridCard(props: DiscoverCardProps) {
  const { item, initialBookmarked } = props;
  const imageUrl = getMediaUrl(item.image) || "/icons/placeholder.svg";
  const chip = statusChip(item, "solid");

  return (
    <Link
      href={hrefFor(item)}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-surface transition-shadow hover:shadow-lg focus-visible:shadow-lg"
    >
      <div className="relative aspect-[2.15/1] w-full shrink-0 overflow-hidden bg-cream-muted">
        <Image
          src={imageUrl}
          alt=""
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
          className="object-cover"
          unoptimized={isProxyMediaUrl(imageUrl)}
        />
        {chip && (
          <Span className={cn(CHIP, "absolute left-3 top-3", chip.className)}>
            {chip.label}
          </Span>
        )}
        <BookmarkButton
          itemId={item.id}
          itemType="cause"
          initialSaved={initialBookmarked ?? false}
        />
      </div>

      <div className="flex flex-1 flex-col p-4">
        <Heading
          as="h2"
          className="line-clamp-2 pt-2 !text-[17px] leading-snug"
        >
          {item.title}
        </Heading>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-ink/60">
          <OrgAvatar name={item.orgName} />
          <Span className="truncate">{item.orgName}</Span>
          {item.verified && (
            <ShieldCheck
              className="h-3.5 w-3.5 shrink-0 text-forest"
              aria-label="Verified"
            />
          )}
        </div>
        <Progress
          value={item.percent}
          aria-label={`${item.percent}% funded`}
          indicatorVariant="cyan"
          className="mt-3 h-1.5 bg-cream-muted"
        />
        <div className="mt-2.5 flex items-center justify-between text-xs">
          <Span className="text-ink/60">
            <Span className="font-semibold text-ink">
              {formatNairaShort(item.raised)}
            </Span>{" "}
            of {formatNairaShort(item.goal)}
          </Span>
          <Span className="text-ink/55">{giftsLabel(item)}</Span>
        </div>
        <CampaignActions {...props} className="mt-auto pt-4" />
      </div>
    </Link>
  );
}
