import { prisma } from "@/lib/prisma";

/**
 * Read-side helpers for the daily_platform_metrics rollup (Ticket 15).
 *
 * Trend/analytics dashboards should read these instead of scanning live
 * transactional tables, so KPIs stay fast and stable after source rows are
 * anonymized or soft-deleted. The rollup is written by
 * lib/analytics/daily-metrics-rollup.ts (cron /api/cron/analytics-retention).
 *
 * Every value returned here is aggregate and contains no personal data.
 */

/** One calendar day's metrics, or null if that day has not been rolled up yet. */
export async function getDailyMetrics(day: Date) {
  const date = new Date(
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()),
  );
  return prisma.daily_platform_metrics.findUnique({ where: { date } });
}

/** All rolled-up days in [from, to] inclusive, oldest-first. */
export async function getDailyMetricsRange(from: Date, to: Date) {
  const start = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()),
  );
  const end = new Date(
    Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()),
  );
  return prisma.daily_platform_metrics.findMany({
    where: { date: { gte: start, lte: end } },
    orderBy: { date: "asc" },
  });
}

export interface MetricsSummary {
  days: number;
  /** Summed counts over the window. */
  totals: {
    created_causes: number;
    created_petitions: number;
    created_wishlists: number;
    approved_causes: number;
    approved_petitions: number;
    removed_causes: number;
    removed_petitions: number;
    removed_wishlists: number;
    donation_count: number;
    gift_count: number;
    signatures: number;
    shares: number;
    follows: number;
    comments: number;
    saves: number;
  };
  /** Summed money over the window (NGN, 2dp). */
  money: {
    donation_amount: number;
    gift_amount: number;
    fee_amount: number;
  };
  /** Per-step funnel totals over the window: { view: n, give: n, ... }. */
  funnel_steps: Record<string, number>;
  /** Days actually present in the rollup (may be < `days` if backfill pending). */
  daysPresent: number;
}

/**
 * Last `days` days of KPIs summed into a single summary for top-line dashboard
 * cards. Falls back gracefully if some days are not yet rolled up (sums only
 * the rows that exist). Pass `days = 30` for the default dashboard window.
 */
export async function getMetricsSummary(days = 30): Promise<MetricsSummary> {
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const rows = await getDailyMetricsRange(from, to);

  const sum = (sel: (r: (typeof rows)[number]) => number) =>
    rows.reduce((acc, r) => acc + sel(r), 0);

  const funnel_steps: Record<string, number> = {};
  for (const r of rows) {
    const steps = (r.funnel_steps ?? {}) as Record<string, number>;
    for (const [step, count] of Object.entries(steps)) {
      funnel_steps[step] = (funnel_steps[step] ?? 0) + Number(count);
    }
  }

  return {
    days,
    daysPresent: rows.length,
    totals: {
      created_causes: sum((r) => r.created_causes),
      created_petitions: sum((r) => r.created_petitions),
      created_wishlists: sum((r) => r.created_wishlists),
      approved_causes: sum((r) => r.approved_causes),
      approved_petitions: sum((r) => r.approved_petitions),
      removed_causes: sum((r) => r.removed_causes),
      removed_petitions: sum((r) => r.removed_petitions),
      removed_wishlists: sum((r) => r.removed_wishlists),
      donation_count: sum((r) => r.donation_count),
      gift_count: sum((r) => r.gift_count),
      signatures: sum((r) => r.signatures),
      shares: sum((r) => r.shares),
      follows: sum((r) => r.follows),
      comments: sum((r) => r.comments),
      saves: sum((r) => r.saves),
    },
    money: {
      donation_amount: sum((r) => Number(r.donation_amount)),
      gift_amount: sum((r) => Number(r.gift_amount)),
      fee_amount: sum((r) => Number(r.fee_amount)),
    },
    funnel_steps,
  };
}
