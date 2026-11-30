"use client";

import Link from "next/link";
import { createColumnHelper } from "@tanstack/react-table";
import type { DataTableFeatures } from "@/components/ui/data-table-features";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Small, Span } from "@/components/marketing/Typography";
import { formatNairaCompact } from "@/lib/campaign-analytics/format";
import { optionLabel } from "@/lib/options/option-label";
import { wishlistStatusOptions } from "@/lib/options/wishlist-analytics.options";
import { wishlistSharePath } from "@/lib/wishlist/payout";
import type { WishlistAnalyticsRow } from "@/types/wishlist-analytics-types";

const columnHelper = createColumnHelper<
  DataTableFeatures,
  WishlistAnalyticsRow
>();

const statusVariant: Record<string, BadgeProps["variant"]> = {
  active: "live",
  archived: "held",
  removed: "critical",
};

export const wishlistAnalyticsColumns = () =>
  columnHelper.columns([
    columnHelper.display({
      id: "wishlist",
      header: "Wishlist",
      cell: ({ row }) => {
        const href = wishlistSharePath(
          row.original.ownerUsername,
          row.original.slug,
        );
        return (
          <Link
            href={href ?? "#"}
            target="_blank"
            className="block min-w-[140px] max-w-[180px] sm:max-w-56"
          >
            <Span className="line-clamp-1 text-sm font-medium text-ink">
              {row.original.title}
            </Span>
            <Small className="line-clamp-1 block text-[11px] text-ink/50">
              {row.original.owner}
            </Small>
          </Link>
        );
      },
    }),
    columnHelper.accessor("giftsTotal", {
      header: "Gifts this period",
      cell: ({ row }) => (
        <Span className="block whitespace-nowrap text-sm tabular-nums text-ink">
          {formatNairaCompact(row.original.giftsTotal)}
          <Small className="block text-[11px] text-ink/50">
            {row.original.giftsCount} gifts
          </Small>
        </Span>
      ),
    }),
    columnHelper.display({
      id: "progress",
      header: "Funded",
      cell: ({ row }) => {
        const pct = Math.round(row.original.progress * 100);
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Progress
              value={pct}
              indicatorVariant={pct >= 100 ? "forest" : "blue"}
              className="h-1.5 w-14 shrink-0 sm:w-20"
              aria-hidden
            />
            <Span className="text-sm tabular-nums text-ink/70">{pct}%</Span>
          </div>
        );
      },
    }),
    columnHelper.display({
      id: "raised",
      header: "Raised / Target",
      cell: ({ row }) => (
        <Span className="block whitespace-nowrap text-sm tabular-nums text-ink">
          {formatNairaCompact(row.original.raisedTotal)}
          <Span className="text-ink/50">
            {" "}
            / {formatNairaCompact(row.original.targetTotal)}
          </Span>
        </Span>
      ),
    }),
    columnHelper.accessor("itemCount", {
      header: "Items",
      cell: (info) => (
        <Span className="whitespace-nowrap text-sm tabular-nums text-ink">
          {info.getValue()}
        </Span>
      ),
    }),
    columnHelper.display({
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge
          variant={statusVariant[row.original.status] ?? "held"}
          className="whitespace-nowrap"
        >
          {optionLabel(wishlistStatusOptions, row.original.status)}
        </Badge>
      ),
    }),
  ]);
