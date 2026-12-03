"use server";

import { runReport } from "@/lib/campaign-analytics/run-report";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { reportingWindow } from "@/lib/campaign-analytics/period";
import { trendSeries } from "@/lib/campaign-analytics/trend-series";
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
} from "@/types/wishlist-analytics-types";

const TOP_PREVIEW = 5;
const TOP_WISHLISTS_LIMIT = 100;

async function completedContributions(
  from: Date,
  to: Date,
): Promise<ContributionPoint[]> {
  const rows = await prisma.wishlist_contributions.findMany({
    where: {
      status: "completed",
      created_at: { gte: from, lt: to },
    },
    select: {
      amount: true,
      created_at: true,
      item_id: true,
    },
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

function rankByItem(rows: ContributionPoint[]) {
  const byItem = new Map<string, { total: number; count: number }>();

  for (const row of rows) {
    const entry = byItem.get(row.itemId) ?? {
      total: 0,
      count: 0,
    };

    entry.total += row.amount;
    entry.count += 1;

    byItem.set(row.itemId, entry);
  }

  return [...byItem.entries()]
    .map(([id, stat]) => ({ id, ...stat }))
    .sort((a, b) => b.total - a.total);
}

async function rankWishlists(
  current: ContributionPoint[],
  limit: number,
): Promise<WishlistAnalyticsRow[]> {
  const rankedItems = rankByItem(current);

  if (rankedItems.length === 0) return [];

  const items = await prisma.wishlist_items.findMany({
    where: {
      id: { in: rankedItems.map((r) => r.id) },
    },
    select: {
      id: true,
      wishlist_id: true,
    },
  });

  const itemToWishlist = new Map(
    items.map((item) => [item.id, item.wishlist_id]),
  );

  const byWishlist = new Map<string, { total: number; count: number }>();

  for (const { id, total, count } of rankedItems) {
    const wishlistId = itemToWishlist.get(id);

    if (!wishlistId) continue;

    const entry = byWishlist.get(wishlistId) ?? {
      total: 0,
      count: 0,
    };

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
      where: {
        id: { in: wishlistIds },
      },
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
      where: {
        wishlist_id: { in: wishlistIds },
      },
      select: {
        wishlist_id: true,
        price: true,
        contributed: true,
        funding_target: true,
        commission_amount: true,
        commission_collected: true,
        net_allocated: true,
      },
    }),
  ]);

  const totalsByWishlist = new Map<
    string,
    {
      target: number;
      raised: number;
      commission: number;
      netAllocated: number;
      count: number;
    }
  >();

  for (const item of allItems) {
    const entry = totalsByWishlist.get(item.wishlist_id) ?? {
      target: 0,
      raised: 0,
      commission: 0,
      netAllocated: 0,
      count: 0,
    };

    const target = item.funding_target
      ? Number(item.funding_target)
      : Number(item.price);
    entry.target += target;
    entry.raised += Number(item.contributed);
    entry.commission += Number(item.commission_collected ?? 0);
    entry.netAllocated += Number(item.net_allocated ?? 0);
    entry.count += 1;

    totalsByWishlist.set(item.wishlist_id, entry);
  }

  const wishlistById = new Map(wishlists.map((wl) => [wl.id, wl]));

  return ranked.map((row) => {
    const wishlist = wishlistById.get(row.id);

    const totals = totalsByWishlist.get(row.id) ?? {
      target: 0,
      raised: 0,
      commission: 0,
      netAllocated: 0,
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
      commissionTotal: totals.commission,
      netAllocatedTotal: totals.netAllocated,
      progress:
        totals.target > 0 ? Math.min(1, totals.raised / totals.target) : 0,
      createdAt:
        wishlist?.created_at.toISOString() ?? new Date(0).toISOString(),
    };
  });
}

async function rankItems(
  current: ContributionPoint[],
  limit: number,
): Promise<WishlistItemRow[]> {
  const ranked = rankByItem(current).slice(0, limit);

  if (ranked.length === 0) return [];

  const items = await prisma.wishlist_items.findMany({
    where: {
      id: { in: ranked.map((r) => r.id) },
    },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      funding_target: true,
      commission_amount: true,
      wishlist: {
        select: { title: true },
      },
    },
  });

  const itemById = new Map(items.map((item) => [item.id, item]));

  return ranked.map((row) => {
    const item = itemById.get(row.id);
    const price = item ? Number(item.price) : 0;
    const contributed = item ? Number(item.contributed) : 0;
    const target = item?.funding_target ? Number(item.funding_target) : price;

    return {
      id: row.id,
      name: item?.name ?? "Item",
      wishlistTitle: item?.wishlist.title ?? "—",
      price,
      target,
      contributed,
      progress: target > 0 ? Math.min(1, contributed / target) : 0,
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
      where: {
        funded_at: { gte: w.from, lt: w.to },
      },
    }),
    prisma.wishlist_items.count({
      where: {
        funded_at: {
          gte: w.previousFrom,
          lt: w.previousTo,
        },
      },
    }),
    prisma.wishlists.count({
      where: { status: "active" },
    }),
    prisma.wishlist_items.aggregate({
      _sum: {
        price: true,
        contributed: true,
        commission_amount: true,
        commission_collected: true,
        net_allocated: true,
      },
    }),
  ]);

  const currentTotal = current.reduce((sum, row) => sum + row.amount, 0);

  const previousTotal = previous.reduce((sum, row) => sum + row.amount, 0);

  const [topWishlists, topItems] = await Promise.all([
    rankWishlists(current, TOP_PREVIEW),
    rankItems(current, TOP_PREVIEW),
  ]);

  return {
    giftsTotal: {
      value: currentTotal,
      previous: previousTotal,
    },
    giftsCount: {
      value: current.length,
      previous: previous.length,
    },
    avgGift: {
      value: current.length > 0 ? currentTotal / current.length : null,
      previous: previous.length > 0 ? previousTotal / previous.length : null,
    },
    fundedItems: {
      value: fundedCurrent,
      previous: fundedPrevious,
    },
    activeWishlists,
    totalRaised: Number(totals._sum.contributed ?? 0),
    totalTarget: Number(totals._sum.price ?? 0),
    totalCommission: Number(totals._sum.commission_collected ?? 0),
    totalNetAllocated: Number(totals._sum.net_allocated ?? 0),
    series: trendSeries(current, period, w.from, w.to),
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
  {
    revalidate: 300,
    tags: [WISHLIST_ANALYTICS_TAG],
  },
);

const getTopWishlistsData = unstable_cache(
  loadTopWishlists,
  ["wishlist-analytics-top-wishlists"],
  {
    revalidate: 300,
    tags: [WISHLIST_ANALYTICS_TAG],
  },
);

export async function getWishlistOverview(period: AnalyticsPeriod) {
  return runReport("Wishlist analytics", period, () =>
    getWishlistOverviewData(period),
  );
}

export async function getTopWishlists(period: AnalyticsPeriod) {
  return runReport("Wishlist analytics", period, () =>
    getTopWishlistsData(period),
  );
}
