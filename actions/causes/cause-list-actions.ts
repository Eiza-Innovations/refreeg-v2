"use server";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  buildCauseCountWhere,
  buildCauseListWhere,
  buildCauseOrderBy,
  hasAmountRangeFilter,
  withinAmountRange,
} from "@/lib/causes/cause-filters";
import {
  DISCOVER_CACHE_SECONDS,
  DISCOVER_CACHE_TAG,
} from "@/lib/causes/discover-constants";
import { mapPrismaToCause } from "@/lib/causes/map-cause";
import { countDonorsByCause } from "@/lib/donations/donor-counts";
import type { Cause, CauseFilterOptions } from "@/types";

async function queryCauses(options: CauseFilterOptions = {}): Promise<Cause[]> {
  const where = await buildCauseListWhere(options);
  const hasAmountRange = hasAmountRangeFilter(options);
  const fetchTake =
    hasAmountRange && options.limit ? options.limit * 4 : options.limit;

  try {
    const data = await prisma.cause.findMany({
      where,
      include: {
        user: {
          select: { fullName: true, profilePhoto: true, isVerified: true },
        },
      },
      orderBy: buildCauseOrderBy(options.sortBy),
      skip: hasAmountRange ? undefined : options.offset,
      take: fetchTake,
    });

    const donorsByCause = await countDonorsByCause(data.map((c) => c.id));

    let causes = data.map((causeRow) => ({
      ...mapPrismaToCause(causeRow),
      donors_count: donorsByCause[causeRow.id] ?? 0,
      profiles: causeRow.user
        ? {
            full_name: causeRow.user.fullName,
            profile_photo: causeRow.user.profilePhoto,
            is_verified: !!causeRow.user.isVerified,
          }
        : undefined,
    }));

    if (hasAmountRange) {
      causes = causes.filter((c) => withinAmountRange(c, options));
      const offset = options.offset || 0;
      causes = causes.slice(offset, offset + (options.limit || causes.length));
    }

    const now = new Date();
    return causes.filter((c) => {
      if (c.status === "expired") return false;
      return !(c.end_date && new Date(c.end_date) < now);
    });
  } catch (error) {
    console.error("Error listing causes:", error);
    throw error;
  }
}

const listCausesCached = unstable_cache(queryCauses, ["public-causes"], {
  revalidate: DISCOVER_CACHE_SECONDS,
  tags: [DISCOVER_CACHE_TAG],
});

export const listCauses = cache(async (options: CauseFilterOptions = {}) => {
  if (options.search?.trim()) return queryCauses(options);
  return listCausesCached(options);
});

export async function countCauses(
  options: CauseFilterOptions = {},
): Promise<number> {
  const where = await buildCauseCountWhere(options);

  try {
    if (hasAmountRangeFilter(options)) {
      const rows = await prisma.cause.findMany({
        where,
        select: { goal: true, raised: true },
      });
      return rows.filter((r) => withinAmountRange(r, options)).length;
    }
    return await prisma.cause.count({ where });
  } catch (error) {
    console.error("Error counting causes:", error);
    throw error;
  }
}

export async function countCausesByCategory(
  options: CauseFilterOptions = {},
): Promise<Record<string, number>> {
  const where = await buildCauseCountWhere(options);
  const counts: Record<string, number> = {};

  try {
    if (hasAmountRangeFilter(options)) {
      const rows = await prisma.cause.findMany({
        where,
        select: { category: true, goal: true, raised: true },
      });
      for (const row of rows) {
        if (!withinAmountRange(row, options)) continue;
        counts[row.category] = (counts[row.category] ?? 0) + 1;
      }
      return counts;
    }

    const groups = await prisma.cause.groupBy({
      by: ["category"],
      where,
      _count: { _all: true },
    });
    for (const group of groups) counts[group.category] = group._count._all;
    return counts;
  } catch (error) {
    console.error("Error counting causes by category:", error);
    throw error;
  }
}

export async function getUserCauses(userId: string): Promise<Cause[]> {
  try {
    const data = await prisma.cause.findMany({
      where: { userId, deleted_at: null, status: "approved" },
      orderBy: { createdAt: "desc" },
    });
    return data.map((d) => mapPrismaToCause(d));
  } catch (error) {
    console.error("Error fetching user causes:", error);
    throw error;
  }
}
