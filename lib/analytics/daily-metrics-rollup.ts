import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface DailyMetricsRollupResult {
  date: Date;
  row: Record<string, unknown>;
}

/**
 * Aggregates one calendar day (UTC) of platform activity into a single
 * `daily_platform_metrics` row with NO personal data, and upserts it (Ticket 15).
 *
 * Dashboards read this small table instead of scanning live transactional
 * tables, so KPIs stay fast and — importantly — stay stable after source rows
 * are anonymized or soft-deleted. This job reads EVERYTHING (tombstoned rows
 * included), which is the analytics view; public/owner queries are the ones
 * that filter on `deleted_at`.
 *
 * Idempotent: upserts on `date`, so re-running for the same day replaces the
 * row. Schedule it daily shortly after UTC midnight (yesterday's data), and
 * re-run on demand to backfill.
 *
 * NOTE on `fee_amount`: there is no fee ledger column on donations today, so
 * the rollup leaves it at 0. Wire `computeFeesForDay(start, end)` here once the
 * fee model lands; the column and dashboard plumbing are already in place.
 *
 * NOTE on `approved_*`: without an `approved_at` timestamp, "approved that day"
 * is approximated as rows whose status is `approved` and whose `updated_at`
 * falls in the window. Add an `approved_at` column to make this exact.
 */
export async function rollupDailyPlatformMetrics(
  day: Date = yesterdayUTC(),
): Promise<DailyMetricsRollupResult> {
  const start = startOfDayUTC(day);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const range = { gte: start, lt: end };

  const [
    createdCauses,
    createdPetitions,
    createdWishlists,
    approvedCauses,
    approvedPetitions,
    removedCauses,
    removedPetitions,
    removedWishlists,
    donationAgg,
    giftAgg,
    signatures,
    shares,
    follows,
    commentsCause,
    commentsPetition,
    saves,
    funnelGroups,
  ] = await Promise.all([
    prisma.cause.count({ where: { createdAt: range } }),
    prisma.petitions.count({ where: { created_at: range } }),
    prisma.wishlists.count({ where: { created_at: range } }),
    prisma.cause.count({
      where: { status: "approved", updatedAt: range },
    }),
    prisma.petitions.count({
      where: { status: "approved", updated_at: range },
    }),
    prisma.cause.count({ where: { deleted_at: range } }),
    prisma.petitions.count({ where: { deleted_at: range } }),
    prisma.wishlists.count({ where: { deleted_at: range } }),
    prisma.donation.aggregate({
      where: { status: "completed", createdAt: range },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.wishlist_contributions.aggregate({
      where: { status: "completed", created_at: range },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.signatures.count({ where: { created_at: range } }),
    prisma.cause_shares.count({ where: { created_at: range } }),
    prisma.campaign_follows.count({ where: { created_at: range } }),
    prisma.comments.count({ where: { created_at: range } }),
    prisma.petition_comments.count({ where: { created_at: range } }),
    prisma.bookmark.count({ where: { created_at: range } }),
    prisma.campaign_funnel_events.groupBy({
      by: ["step"],
      where: { created_at: range },
      _count: { _all: true },
    }),
  ]);

  const funnel_steps: Record<string, number> = {};
  for (const g of funnelGroups) {
    funnel_steps[g.step] = g._count._all;
  }

  const data = {
    created_causes: createdCauses,
    created_petitions: createdPetitions,
    created_wishlists: createdWishlists,
    approved_causes: approvedCauses,
    approved_petitions: approvedPetitions,
    removed_causes: removedCauses,
    removed_petitions: removedPetitions,
    removed_wishlists: removedWishlists,
    donation_count: donationAgg._count._all,
    donation_amount: toDecimal(donationAgg._sum.amount),
    gift_count: giftAgg._count._all,
    gift_amount: toDecimal(giftAgg._sum.amount),
    fee_amount: new Prisma.Decimal(0), // TODO: wire to fee ledger (see header).
    signatures,
    shares,
    follows,
    comments: commentsCause + commentsPetition,
    saves,
    funnel_steps,
  };

  const row = await prisma.daily_platform_metrics.upsert({
    where: { date: start },
    create: { date: start, ...data },
    update: data,
  });

  return { date: start, row };
}

/** Upsert several recent days at once (e.g. backfill or a retry window). */
export async function rollupDailyPlatformMetricsRange(
  fromInclusive: Date,
  toInclusive: Date,
): Promise<DailyMetricsRollupResult[]> {
  const out: DailyMetricsRollupResult[] = [];
  for (
    let cursor = startOfDayUTC(fromInclusive);
    cursor.getTime() <= startOfDayUTC(toInclusive).getTime();
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000)
  ) {
    out.push(await rollupDailyPlatformMetrics(cursor));
  }
  return out;
}

function startOfDayUTC(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

function yesterdayUTC(): Date {
  const now = new Date();
  return new Date(now.getTime() - 24 * 60 * 60 * 1000);
}

function toDecimal(value: Prisma.Decimal | null): Prisma.Decimal {
  return value ?? new Prisma.Decimal(0);
}
