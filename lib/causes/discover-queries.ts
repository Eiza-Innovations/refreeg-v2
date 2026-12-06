import {
  listCauses,
  countCauses,
  countCausesByCategory,
} from "@/actions/causes/cause-list-actions";
import {
  listPetitions,
  countPetitions,
  countPetitionsByCategory,
} from "@/actions/petitions/petition-actions";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  DISCOVER_CACHE_SECONDS,
  DISCOVER_CACHE_TAG,
  DISCOVER_RESULT_CAP,
} from "@/lib/causes/discover-constants";
import {
  causeToDiscoverItem,
  niceCeiling,
  petitionToDiscoverItem,
} from "@/lib/causes/discover-helpers";
import type {
  DiscoverFilters,
  DiscoverItem,
  DiscoverQueryFilters,
} from "@/types/discover-types";

export function queryFilters(filters: DiscoverFilters): DiscoverQueryFilters {
  return {
    categories: filters.categories?.length
      ? [...filters.categories].sort()
      : undefined,
    location: filters.location,
    urgentOnly: filters.urgentOnly,
    verifiedOnly: filters.verifiedOnly,
    claimedOnly: filters.claimedOnly,
    minAmountNeeded: filters.minAmountNeeded,
    maxAmountNeeded: filters.maxAmountNeeded,
    includeType: filters.includeType,
    search: filters.search,
  };
}

function cachedByArgs<I extends { search?: string }, T>(
  name: string,
  run: (args: I) => Promise<T>,
) {
  const cached = unstable_cache(
    (json: string) => run(JSON.parse(json) as I),
    [name],
    { revalidate: DISCOVER_CACHE_SECONDS, tags: [DISCOVER_CACHE_TAG] },
  );
  return (args: I) =>
    args.search?.trim() ? run(args) : cached(JSON.stringify(args));
}

export const getCappedItems = cachedByArgs(
  "discover-capped-items",
  async (filters: DiscoverQueryFilters): Promise<DiscoverItem[]> => {
    const includeCauses = filters.includeType !== "petitions";
    const includePetitions = filters.includeType !== "campaigns";

    const [causes, petitions] = await Promise.all([
      includeCauses
        ? listCauses({
            categories: filters.categories,
            search: filters.search,
            location: filters.location,
            urgentOnly: filters.urgentOnly,
            verifiedOnly: filters.verifiedOnly,
            claimedOnly: filters.claimedOnly,
            minAmountNeeded: filters.minAmountNeeded,
            maxAmountNeeded: filters.maxAmountNeeded,
            limit: DISCOVER_RESULT_CAP,
          })
        : Promise.resolve([]),
      includePetitions
        ? listPetitions({
            categories: filters.categories,
            search: filters.search,
            verifiedOnly: filters.verifiedOnly,
            limit: DISCOVER_RESULT_CAP,
          })
        : Promise.resolve([]),
    ]);

    return [
      ...causes.map(causeToDiscoverItem),
      ...petitions.map(petitionToDiscoverItem),
    ];
  },
);

export const getResultCount = cachedByArgs(
  "discover-result-count",
  async (filters: DiscoverQueryFilters): Promise<number> => {
    const includeCauses = filters.includeType !== "petitions";
    const includePetitions = filters.includeType !== "campaigns";

    const [causeCount, petitionCount] = await Promise.all([
      includeCauses
        ? countCauses({
            categories: filters.categories,
            search: filters.search,
            location: filters.location,
            urgentOnly: filters.urgentOnly,
            verifiedOnly: filters.verifiedOnly,
            claimedOnly: filters.claimedOnly,
            minAmountNeeded: filters.minAmountNeeded,
            maxAmountNeeded: filters.maxAmountNeeded,
          })
        : Promise.resolve(0),
      includePetitions
        ? countPetitions({
            categories: filters.categories,
            search: filters.search,
            verifiedOnly: filters.verifiedOnly,
          })
        : Promise.resolve(0),
    ]);

    return causeCount + petitionCount;
  },
);

export const computeFacets = cachedByArgs(
  "discover-facets",
  async (
    args: Omit<DiscoverQueryFilters, "categories"> & { categoryIds: string[] },
  ) => {
    const includeCauses = args.includeType !== "petitions";
    const includePetitions = args.includeType !== "campaigns";

    const [causeCounts, petitionCounts] = await Promise.all([
      includeCauses
        ? countCausesByCategory({
            search: args.search,
            location: args.location,
            urgentOnly: args.urgentOnly,
            verifiedOnly: args.verifiedOnly,
            minAmountNeeded: args.minAmountNeeded,
            maxAmountNeeded: args.maxAmountNeeded,
          })
        : Promise.resolve({} as Record<string, number>),
      includePetitions
        ? countPetitionsByCategory({
            search: args.search,
            verifiedOnly: args.verifiedOnly,
          })
        : Promise.resolve({} as Record<string, number>),
    ]);

    return args.categoryIds.map((id) => ({
      category: id,
      count: (causeCounts[id] ?? 0) + (petitionCounts[id] ?? 0),
    }));
  },
);

export async function countGifts(
  causeIds: string[],
): Promise<Record<string, number>> {
  if (causeIds.length === 0) return {};
  const grouped = await prisma.donation.groupBy({
    by: ["causeId"],
    _count: { causeId: true },
    where: { causeId: { in: causeIds }, status: "completed" },
  });
  return Object.fromEntries(grouped.map((g) => [g.causeId, g._count.causeId]));
}

/** Rounds up to a clean slider step: whole millions, else hundred-thousands. */
export const computeRailData = unstable_cache(
  async () => {
    const open = await prisma.cause.findMany({
      where: { status: "approved", paused: false, compliance_paused: false },
      select: { location: true, goal: true, raised: true },
    });

    const cityCounts = new Map<string, number>();
    let maxNeeded = 0;
    for (const cause of open) {
      const city = cause.location?.split(",")[0]?.trim();
      if (city) cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
      const needed = Number(cause.goal || 0) - Number(cause.raised || 0);
      if (needed > maxNeeded) maxNeeded = needed;
    }

    return {
      topCities: [...cityCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name]) => name),
      amountCeiling: niceCeiling(maxNeeded),
    };
  },
  ["discover-rail-data"],
  { revalidate: DISCOVER_CACHE_SECONDS, tags: [DISCOVER_CACHE_TAG] },
);
