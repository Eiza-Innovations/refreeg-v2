"use server";

import { unstable_cache } from "next/cache";
import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { prisma } from "@/lib/prisma";
import { DAY_MS, reportingWindow } from "@/lib/campaign-analytics/period";
import { analyticsPeriodSchema } from "@/lib/schemas/campaign-analytics.schema";
import {
  WISHLIST_ANALYTICS_TAG,
  wishlistOwnerName,
  wishlistOwnerSelect,
} from "@/lib/wishlist-analytics/shared";
import type { AnalyticsPeriod } from "@/types/campaign-analytics-types";
import type {
  ContributionPoint,
  WishlistAnalyticsRow,
  WishlistItemRow,
  WishlistOverview,
  WishlistTrendPoint,
} from "@/types/wishlist-analytics-types";

const TOP_PREVIEW = 5;
const TOP_WISHLISTS_LIMIT = 100;
const SERIES_MAX_BUCKETS = 31;

// The reporting window is anchored to Lagos wall-clock (WAT, see
// lib/campaign-analytics/period.ts); these formatters read the same timezone so
// a gift at 23:59 WAT lands in the last hour of a "day" window, not the next.
const lagosHour = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  hour12: false,
  timeZone: "Africa/Lagos",
});
const lagosDay = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  timeZone: "Africa/Lagos",
});
const lagosMonth = new Intl.DateTimeFormat("en-GB", {
  month: "numeric",
  timeZone: "Africa/Lagos",
});
const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

async function completedContributions(
  from: Date,
  to: Date,
): Promise<ContributionPoint[]> {
  const rows = await prisma.wishlist_contributions.findMany({
    where: { status: "completed", created_at: { gte: from, lt: to } },
    select: { amount: true, created_at: true, item_id: true },
    orderBy: { created_at: "asc" },
  });
  return rows.flatMap((row) =>
    row.item_id
      ? [
          {
            amount: Number(row.amount),
            createdAt: row.created_at,
            itemId: row.item_id,
          },
        ]
      : [],
  );
}

function hourLabel(hour: number) {
  const h = ((hour + 11) % 12) + 1;
  return `${h}${hour < 12 ? "a" : "p"}`;
}

/** Bucket contributions into a trend series sized for the period; Decimal→number already done. */
function buildSeries(
  rows: ContributionPoint[],
  period: AnalyticsPeriod,
  from: Date,
  to: Date,
): WishlistTrendPoint[] {
  const rawBuckets =
    period === "day"
      ? 24
      : period === "year"
        ? 12
        : Math.max(1, Math.ceil((to.getTime() - from.getTime()) / DAY_MS));
  const total = Math.min(rawBuckets, SERIES_MAX_BUCKETS);
  const buckets = Array.from({ length: total }, () => ({
    amount: 0,
    count: 0,
  }));

  for (const row of rows) {
    if (row.createdAt < from || row.createdAt >= to) continue;
    let idx =
      period === "day"
        ? Number(lagosHour.format(row.createdAt))
        : period === "year"
          ? Number(lagosMonth.format(row.createdAt)) - 1
          : Number(lagosDay.format(row.createdAt)) - 1;
    // A long month window that exceeds the cap folds older days into the last bucket.
    if (period === "month" && idx >= total) idx = total - 1;
    if (idx < 0 || idx >= total) continue;
    buckets[idx].amount += row.amount;
    buckets[idx].count += 1;
  }

  return buckets.map((bucket, idx) => ({
    label:
      period === "day"
        ? hourLabel(idx)
        : period === "year"
          ? MONTH_LABELS[idx]
          : `${idx + 1}`,
    amount: bucket.amount,
    count: bucket.count,
  }));
}

function rankByItem(rows: ContributionPoint[]) {
  const byItem = new Map<string, { total: number; count: number }>();
  for (const row of rows) {
    const entry = byItem.get(row.itemId) ?? { total: 0, count: 0 };
    entry.total += row.amount;
    entry.count += 1;
    byItem.set(row.itemId, entry);
  }
  return [...byItem.entries()]
    .map(([id, stat]) => ({ id, ...stat }))
    .sort((a, b) => b.total - a.total);
}

/** Wishlists ranked by gift volume in the period, with all-time target/raised joined. */
async function rankWishlists(
  current: ContributionPoint[],
  limit: number,
): Promise<WishlistAnalyticsRow[]> {
  const rankedItems = rankByItem(current);
  if (rankedItems.length === 0) return [];

  const items = await prisma.wishlist_items.findMany({
    where: { id: { in: rankedItems.map((r) => r.id) } },
    select: { id: true, wishlist_id: true },
  });
  const itemToWishlist = new Map(
    items.map((item) => [item.id, item.wishlist_id]),
  );

  const byWishlist = new Map<string, { total: number; count: number }>();
  for (const { id, total, count } of rankedItems) {
    const wishlistId = itemToWishlist.get(id);
    if (!wishlistId) continue;
    const entry = byWishlist.get(wishlistId) ?? { total: 0, count: 0 };
    entry.total += total;
    entry.count += count;
    byWishlist.set(wishlistId, entry);
  }

  const ranked = [...byWishlist.entries()]
    .map(([id, stat]) => ({ id, ...stat }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
  if (ranked.length === 0) return [];

  const wishlistIds = ranked.map((r) => r.id);
  const [wishlists, allItems] = await Promise.all([
    prisma.wishlists.findMany({
      where: { id: { in: wishlistIds } },
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        is_public: true,
        created_at: true,
        user: { select: wishlistOwnerSelect },
      },
    }),
    prisma.wishlist_items.findMany({
      where: { wishlist_id: { in: wishlistIds } },
      select: { wishlist_id: true, price: true, contributed: true },
    }),
  ]);

  const totalsByWishlist = new Map<
    string,
    { target: number; raised: number; count: number }
  >();
  for (const item of allItems) {
    const entry = totalsByWishlist.get(item.wishlist_id) ?? {
      target: 0,
      raised: 0,
      count: 0,
    };
    entry.target += Number(item.price);
    entry.raised += Number(item.contributed);
    entry.count += 1;
    totalsByWishlist.set(item.wishlist_id, entry);
  }
  const wishlistById = new Map(wishlists.map((wl) => [wl.id, wl]));

  return ranked.map((row) => {
    const wishlist = wishlistById.get(row.id);
    const totals = totalsByWishlist.get(row.id) ?? {
      target: 0,
      raised: 0,
      count: 0,
    };
    return {
      id: row.id,
      title: wishlist?.title ?? "Untitled",
      slug: wishlist?.slug ?? "",
      owner: wishlist ? wishlistOwnerName(wishlist.user) : "Unknown owner",
      ownerUsername: wishlist?.user.username ?? "",
      status: wishlist?.status ?? "active",
      isPublic: wishlist?.is_public ?? false,
      itemCount: totals.count,
      giftsTotal: row.total,
      giftsCount: row.count,
      targetTotal: totals.target,
      raisedTotal: totals.raised,
      progress:
        totals.target > 0 ? Math.min(1, totals.raised / totals.target) : 0,
      createdAt:
        wishlist?.created_at.toISOString() ?? new Date(0).toISOString(),
    };
  });
}

/** Most-gifted items in the period, with their wishlist and funding progress joined. */
async function rankItems(
  current: ContributionPoint[],
  limit: number,
): Promise<WishlistItemRow[]> {
  const ranked = rankByItem(current).slice(0, limit);
  if (ranked.length === 0) return [];

  const items = await prisma.wishlist_items.findMany({
    where: { id: { in: ranked.map((r) => r.id) } },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      wishlist: { select: { title: true } },
    },
  });
  const itemById = new Map(items.map((item) => [item.id, item]));

  return ranked.map((row) => {
    const item = itemById.get(row.id);
    const price = item ? Number(item.price) : 0;
    const contributed = item ? Number(item.contributed) : 0;
    return {
      id: row.id,
      name: item?.name ?? "Item",
      wishlistTitle: item?.wishlist.title ?? "—",
      price,
      contributed,
      progress: price > 0 ? Math.min(1, contributed / price) : 0,
      giftsTotal: row.total,
      giftsCount: row.count,
    };
  });
}

async function loadOverview(
  period: AnalyticsPeriod,
): Promise<WishlistOverview> {
  const w = reportingWindow(period);

  const [
    current,
    previous,
    fundedCurrent,
    fundedPrevious,
    activeWishlists,
    totals,
  ] = await Promise.all([
    completedContributions(w.from, w.to),
    completedContributions(w.previousFrom, w.previousTo),
    prisma.wishlist_items.count({
      where: { funded_at: { gte: w.from, lt: w.to } },
    }),
    prisma.wishlist_items.count({
      where: { funded_at: { gte: w.previousFrom, lt: w.previousTo } },
    }),
    prisma.wishlists.count({ where: { status: "active" } }),
    prisma.wishlist_items.aggregate({
      _sum: { price: true, contributed: true },
    }),
  ]);

  const currentTotal = current.reduce((sum, row) => sum + row.amount, 0);
  const previousTotal = previous.reduce((sum, row) => sum + row.amount, 0);

  const [topWishlists, topItems] = await Promise.all([
    rankWishlists(current, TOP_PREVIEW),
    rankItems(current, TOP_PREVIEW),
  ]);

  return {
    giftsTotal: { value: currentTotal, previous: previousTotal },
    giftsCount: { value: current.length, previous: previous.length },
    avgGift: {
      value: current.length > 0 ? currentTotal / current.length : null,
      previous: previous.length > 0 ? previousTotal / previous.length : null,
    },
    fundedItems: { value: fundedCurrent, previous: fundedPrevious },
    activeWishlists,
    totalRaised: Number(totals._sum.contributed ?? 0),
    totalTarget: Number(totals._sum.price ?? 0),
    series: buildSeries(current, period, w.from, w.to),
    cohortLabel: w.label,
    topWishlists,
    topItems,
  };
}

async function loadTopWishlists(
  period: AnalyticsPeriod,
): Promise<WishlistAnalyticsRow[]> {
  const w = reportingWindow(period);
  const current = await completedContributions(w.from, w.to);
  return rankWishlists(current, TOP_WISHLISTS_LIMIT);
}

const getWishlistOverviewData = unstable_cache(
  loadOverview,
  ["wishlist-analytics-overview"],
  { revalidate: 300, tags: [WISHLIST_ANALYTICS_TAG] },
);

const getTopWishlistsData = unstable_cache(
  loadTopWishlists,
  ["wishlist-analytics-top-wishlists"],
  { revalidate: 300, tags: [WISHLIST_ANALYTICS_TAG] },
);

async function runReport<T>(
  period: AnalyticsPeriod | null,
  load: () => Promise<T>,
) {
  try {
    await requireAdminOrManager();
    if (period !== null && !analyticsPeriodSchema.safeParse(period).success) {
      return { success: false, error: "Unknown period", data: null };
    }
    return { success: true, error: null, data: await load() };
  } catch (error) {
    console.error("Wishlist analytics report failed:", error);
    return {
      success: false,
      error: "Couldn't load this report. Try again.",
      data: null,
    };
  }
}

export async function getWishlistOverview(period: AnalyticsPeriod) {
  return runReport(period, () => getWishlistOverviewData(period));
}

export async function getTopWishlists(period: AnalyticsPeriod) {
  return runReport(period, () => getTopWishlistsData(period));
}
