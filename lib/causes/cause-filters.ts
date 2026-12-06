import type { Prisma } from "@prisma/client";
import { ftsCauseIds } from "@/lib/causes/search-fts";
import { UNCLAIMED_OWNER_EMAIL } from "@/lib/causes/recovered-causes";
import type { CauseFilterOptions } from "@/types";

/** Only public campaigns: the listing actions are callable from the browser. */
const PUBLIC_CAUSE_WHERE = {
  deleted_at: null,
  status: "approved",
  compliance_paused: false,
  paused: false,
} satisfies Prisma.CauseWhereInput;

async function searchMatches(
  options: CauseFilterOptions,
): Promise<Prisma.CauseWhereInput[] | undefined> {
  const needle = options.search?.trim();
  if (!needle) return undefined;
  const ftsIds = await ftsCauseIds(needle);
  return [
    { title: { contains: needle, mode: "insensitive" } },
    { description: { contains: needle, mode: "insensitive" } },
    ...(ftsIds ? [{ id: { in: ftsIds } }] : []),
  ];
}

function categoryFilter(
  options: CauseFilterOptions,
): Prisma.CauseWhereInput | undefined {
  if (options.categories && options.categories.length > 0) {
    return { category: { in: options.categories } };
  }
  if (options.category && options.category !== "all") {
    return { category: options.category };
  }
  return undefined;
}

function detailFilters(options: CauseFilterOptions): Prisma.CauseWhereInput {
  const where: Prisma.CauseWhereInput = {};
  const location = options.location?.trim();
  if (location) where.location = { contains: location, mode: "insensitive" };

  if (options.urgentOnly) {
    const sevenDaysFromNow = new Date();
    sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
    where.end_date = { gt: new Date(), lte: sevenDaysFromNow };
  }

  if (options.verifiedOnly) where.user = { isVerified: true };
  if (options.claimedOnly) {
    where.user = {
      ...(where.user as Prisma.UserWhereInput | undefined),
      email: { not: UNCLAIMED_OWNER_EMAIL },
    };
  }
  return where;
}

export async function buildCauseListWhere(
  options: CauseFilterOptions,
): Promise<Prisma.CauseWhereInput> {
  const search = await searchMatches(options);
  return {
    ...PUBLIC_CAUSE_WHERE,
    ...categoryFilter(options),
    ...(search ? { OR: search } : {}),
    ...detailFilters(options),
  };
}

export async function buildCauseCountWhere(
  options: CauseFilterOptions,
): Promise<Prisma.CauseWhereInput> {
  const search = await searchMatches(options);
  return {
    ...PUBLIC_CAUSE_WHERE,
    OR: [{ end_date: null }, { end_date: { gt: new Date() } }],
    ...categoryFilter(options),
    ...(search ? { AND: [{ OR: search }] } : {}),
    ...detailFilters(options),
  };
}

export function buildCauseOrderBy(
  sortBy: CauseFilterOptions["sortBy"],
):
  | Prisma.CauseOrderByWithRelationInput
  | Prisma.CauseOrderByWithRelationInput[] {
  switch (sortBy) {
    case "most-funded":
      return [{ raised: "desc" }, { createdAt: "desc" }];
    case "ending-soon":
      return { end_date: "asc" };
    default:
      return { createdAt: "desc" };
  }
}

export function hasAmountRangeFilter(options: CauseFilterOptions) {
  return options.minAmountNeeded != null || options.maxAmountNeeded != null;
}

export function withinAmountRange(
  row: { goal: unknown; raised: unknown },
  options: CauseFilterOptions,
) {
  const needed = Number(row.goal || 0) - Number(row.raised || 0);
  if (options.minAmountNeeded != null && needed < options.minAmountNeeded)
    return false;
  if (options.maxAmountNeeded != null && needed > options.maxAmountNeeded)
    return false;
  return true;
}
