"use server";

import { listCauses, countCauses } from "./cause-list-actions";
import { listPetitions, countPetitions } from "../petitions/petition-actions";
import { searchOrganizations } from "../users/organization-actions";
import {
  filterChips,
  withoutChip,
  type FilterChip,
} from "@/lib/causes/discover-summary";
import {
  DISCOVER_EMPTY_SEARCH,
  DISCOVER_RESULT_CAP,
} from "@/lib/causes/discover-constants";
import { compareDiscoverItems } from "@/lib/causes/discover-helpers";
import {
  computeFacets,
  computeRailData,
  countGifts,
  getCappedItems,
  getResultCount,
  queryFilters,
} from "@/lib/causes/discover-queries";
import type {
  DiscoverEmptyExplanation,
  DiscoverFilters,
  DiscoverItem,
} from "@/types/discover-types";

export async function listDiscoverResults(
  filters: DiscoverFilters,
  { limit, offset }: { limit: number; offset: number },
) {
  const sortBy = filters.sortBy || "newest";

  let items: DiscoverItem[] = [
    ...(await getCappedItems(queryFilters(filters))),
  ];

  if (filters.nearGoalOnly) {
    items = items.filter((i) => i.percent >= 90 && i.percent < 100);
  }

  items.sort((a, b) => compareDiscoverItems(a, b, sortBy));

  const cappedTotal = Math.min(items.length, DISCOVER_RESULT_CAP);
  const page = items.slice(offset, offset + limit);
  const giftCounts = await countGifts(
    page.filter((i) => i.type === "campaign").map((i) => i.id),
  );

  return {
    items: page.map((i) =>
      i.type === "campaign" ? { ...i, giftCount: giftCounts[i.id] ?? 0 } : i,
    ),
    hasMore: offset + page.length < cappedTotal,
  };
}

export async function countDiscoverResults(
  filters: DiscoverFilters,
): Promise<number> {
  if (filters.nearGoalOnly) {
    const items = await getCappedItems(queryFilters(filters));
    return items.filter((i) => i.percent >= 90 && i.percent < 100).length;
  }
  return getResultCount(queryFilters(filters));
}

/**
 * Why a filter set has no results: the one filter whose removal brings back
 * the most results, and how many campaigns the chosen causes have on their
 * own (for "There are 154 water campaigns, but none in Kano").
 */
export async function explainNoResults(
  filters: DiscoverFilters,
): Promise<DiscoverEmptyExplanation> {
  const chips = filterChips(filters);
  const otherChips = chips.filter((c) => c.key !== "categories");
  const hasCauses = !!filters.categories?.length;

  const candidates: FilterChip[] = [
    ...otherChips,
    ...(hasCauses ? [{ key: "categories" as const, label: "" }] : []),
  ];

  const [counts, causeOnlyCount] = await Promise.all([
    Promise.all(
      candidates.map((chip) =>
        countDiscoverResults(withoutChip(filters, { key: chip.key })),
      ),
    ),
    hasCauses && otherChips.length
      ? countDiscoverResults({
          categories: filters.categories,
          search: filters.search,
          includeType: filters.includeType,
        })
      : Promise.resolve(null),
  ]);

  let best: DiscoverEmptyExplanation["suggestion"] = null;
  candidates.forEach((chip, i) => {
    if (counts[i] > 0 && (!best || counts[i] > best.count)) {
      best = { ...chip, count: counts[i] };
    }
  });

  return { suggestion: best, causeOnlyCount };
}

export async function getDiscoverFacets(
  filters: Omit<DiscoverFilters, "categories">,
  categoryIds: string[],
) {
  const { categories: _categories, ...scoped } = queryFilters(filters);
  return computeFacets({ ...scoped, categoryIds });
}

export async function searchDiscover(query: string) {
  const trimmed = query.trim();
  if (!trimmed) return DISCOVER_EMPTY_SEARCH;

  const [campaigns, petitions, organizations, campaignCount, petitionCount] =
    await Promise.all([
      listCauses({ search: trimmed, limit: 4 }),
      listPetitions({ search: trimmed, limit: 4 }),
      searchOrganizations(trimmed, 4),
      countCauses({ search: trimmed }),
      countPetitions({ search: trimmed }),
    ]);

  return {
    campaigns,
    petitions,
    organizations,
    totalCount: campaignCount + petitionCount + organizations.length,
  };
}

/** Quick-pick cities and the amount slider's upper bound, from open campaigns. */
export async function getDiscoverRailData(): Promise<{
  topCities: string[];
  amountCeiling: number;
}> {
  return computeRailData();
}
