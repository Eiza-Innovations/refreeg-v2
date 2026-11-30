"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Small, Span } from "@/components/marketing/Typography";
import { AnalyticsHeader } from "@/components/admin/campaign-analytics/AnalyticsHeader";
import { KpiCard } from "@/components/admin/campaign-analytics/KpiCard";
import { WishlistTrendChart } from "@/components/admin/wishlist-analytics/WishlistTrendChart";
import { useAnalyticsPeriod } from "@/hooks/use-campaign-analytics";
import { useWishlistOverview } from "@/hooks/use-wishlist-analytics";
import { downloadCsv } from "@/lib/download-csv";
import {
  formatNairaCompact,
  percentChange,
} from "@/lib/campaign-analytics/format";
import { wishlistAnalyticsColumns } from "./top-wishlists/columns";

const BASE = "/dashboard/admin/wishlist-analytics";

// percentChange already returns null when either side is null, so avgGift (which
// is null when no gifts were made) flows through unchanged.
const changeOf = (
  current: number | null,
  previous: number | null,
  compare: boolean,
) => (compare ? percentChange(current, previous) : undefined);

export function WishlistAnalyticsClient() {
  const router = useRouter();
  const { period, compare } = useAnalyticsPeriod();
  const overview = useWishlistOverview(period);
  const columns = useMemo(() => wishlistAnalyticsColumns(), []);
  const data = overview.data;

  const handleExport = () => {
    if (!data) return;
    downloadCsv(
      `wishlist-analytics-${period}`,
      ["Metric", "This period", "Last period"],
      [
        [
          "Total gifts (₦)",
          data.giftsTotal.value != null ? Math.round(data.giftsTotal.value) : 0,
          data.giftsTotal.previous != null
            ? Math.round(data.giftsTotal.previous)
            : 0,
        ],
        ["Gift count", data.giftsCount.value, data.giftsCount.previous],
        [
          "Average gift (₦)",
          data.avgGift.value != null ? Math.round(data.avgGift.value) : "",
          data.avgGift.previous != null
            ? Math.round(data.avgGift.previous)
            : "",
        ],
        ["Items funded", data.fundedItems.value, data.fundedItems.previous],
        ["Active wishlists", data.activeWishlists, ""],
        ...data.topWishlists.map((row) => [
          row.title,
          Math.round(row.giftsTotal),
          row.giftsCount,
        ]),
      ],
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <AnalyticsHeader
        title="Wishlist analytics"
        description="How wishlists receive gifts, which items get funded, and which wishlists lead the period."
        landingHref={BASE}
        crumbRootLabel="Wishlist analytics"
        onExport={data ? handleExport : undefined}
      />

      {overview.error ? (
        <EmptyState
          variant="page"
          className="py-16"
          icon={<AlertTriangle className="h-7 w-7 text-rust" />}
          title="Wishlist analytics are unavailable"
          description={overview.error}
          action={
            <Button variant="ink" size="sm" onClick={() => router.refresh()}>
              Try again
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 sm:grid-cols-2 lg:grid-cols-4">
            {!data ? (
              Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-28 rounded-xl" />
              ))
            ) : (
              <>
                <KpiCard
                  label="Gift volume"
                  value={formatNairaCompact(data.giftsTotal.value ?? 0)}
                  chip="this period"
                  chipVariant="forest"
                  change={changeOf(
                    data.giftsTotal.value,
                    data.giftsTotal.previous,
                    compare,
                  )}
                />
                <KpiCard
                  label="Gifts"
                  value={String(data.giftsCount.value)}
                  chip="count"
                  chipVariant="blue"
                  change={changeOf(
                    data.giftsCount.value,
                    data.giftsCount.previous,
                    compare,
                  )}
                />
                <KpiCard
                  label="Average gift"
                  value={
                    data.avgGift.value == null
                      ? "—"
                      : formatNairaCompact(data.avgGift.value)
                  }
                  chip="per gift"
                  chipVariant="held"
                  change={changeOf(
                    data.avgGift.value,
                    data.avgGift.previous,
                    compare,
                  )}
                />
                <KpiCard
                  label="Items funded"
                  value={String(data.fundedItems.value)}
                  chip="reached goal"
                  chipVariant="forest"
                  change={changeOf(
                    data.fundedItems.value,
                    data.fundedItems.previous,
                    compare,
                  )}
                />
              </>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
            <Card variant="surface" className="min-w-0">
              <CardHeader className="space-y-0.5 pb-2">
                <CardTitle className="text-base">Gifts over time</CardTitle>
                <Small className="block text-ink/50">
                  {data?.cohortLabel ?? "this period"} ·{" "}
                  {data
                    ? `${formatNairaCompact(data.totalRaised)} raised across all wishlists`
                    : ""}
                </Small>
              </CardHeader>
              <CardContent>
                {!data ? (
                  <Skeleton className="h-40 w-full" />
                ) : data.series.every((point) => point.amount === 0) ? (
                  <EmptyState
                    title="No gifts in this period"
                    description="Gifts will appear here as contributors fund wishlist items."
                  />
                ) : (
                  <WishlistTrendChart series={data.series} />
                )}
              </CardContent>
            </Card>

            <Card variant="surface" className="min-w-0">
              <CardHeader className="space-y-0.5 pb-2">
                <CardTitle className="text-base">Top gifted items</CardTitle>
                <Small className="block text-ink/50">
                  By gift volume this period
                </Small>
              </CardHeader>
              <CardContent>
                {!data ? (
                  <Skeleton className="h-40 w-full" />
                ) : data.topItems.length === 0 ? (
                  <EmptyState
                    title="No item gifts yet"
                    description="The most-gifted items this period will surface here."
                  />
                ) : (
                  <ul className="space-y-3">
                    {data.topItems.map((item) => {
                      const pct = Math.round(item.progress * 100);
                      return (
                        <li key={item.id} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <Span className="min-w-0 flex-1 truncate text-sm text-ink">
                              {item.name}
                            </Span>
                            <Small className="shrink-0 tabular-nums text-ink/60">
                              {formatNairaCompact(item.giftsTotal)}
                            </Small>
                          </div>
                          <div className="flex items-center gap-2">
                            <Progress
                              value={pct}
                              indicatorVariant="forest"
                              className="h-1.5 w-24 shrink-0 sm:w-auto sm:flex-1"
                              aria-hidden
                            />
                            <Small className="min-w-0 flex-1 truncate text-right text-[11px] text-ink/40 sm:max-w-[45%]">
                              {item.wishlistTitle}
                            </Small>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card variant="surface" className="min-w-0 overflow-hidden py-0">
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 border-b border-hairline px-4 py-3 sm:px-6">
              <CardTitle className="text-base">
                Top wishlists by gift volume
              </CardTitle>
              <Link
                href={`${BASE}/top-wishlists`}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-accent hover:underline"
              >
                All wishlists
                <ArrowRight className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {!data ? (
                <Skeleton className="m-4 h-32" />
              ) : data.topWishlists.length === 0 ? (
                <EmptyState
                  className="m-4"
                  title="No wishlist gifts yet"
                  description="Wishlists that receive gifts this period will rank here."
                />
              ) : (
                <DataTable
                  columns={columns}
                  data={data.topWishlists.slice(0, 5)}
                />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
