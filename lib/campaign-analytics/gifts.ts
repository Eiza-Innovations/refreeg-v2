import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DAY_MS } from "@/lib/campaign-analytics/period";
import type {
  DayTotal,
  LifetimeResult,
  ReportingWindow,
  WindowTotal,
} from "@/types/campaign-analytics-types";

const DAY_SECONDS = DAY_MS / 1000;

/** Completed card and crypto gifts made before `to`, optionally from `from`. */
function completedGifts(to: Date, from?: Date) {
  const since = from ? Prisma.sql`AND created_at >= ${from}` : Prisma.empty;
  return Prisma.sql`
    SELECT cause_id, created_at, amount FROM donations
    WHERE status = 'completed' AND created_at < ${to} ${since}
    UNION ALL
    SELECT cause_id, created_at, amount_in_naira FROM crypto_donations
    WHERE status = 'completed' AND created_at < ${to} ${since}`;
}

/** Each campaign's money in this period and in the one it is compared with. */
export function windowTotals(w: ReportingWindow) {
  return prisma.$queryRaw<WindowTotal[]>(Prisma.sql`
    SELECT cause_id::text AS id,
      COALESCE(SUM(amount) FILTER (WHERE created_at >= ${w.from}), 0)::float8 AS current,
      COALESCE(SUM(amount) FILTER (WHERE created_at < ${w.previousTo}), 0)::float8 AS previous
    FROM (${completedGifts(w.to, w.previousFrom)}) g
    GROUP BY cause_id`);
}

/** Money per campaign per 24 hours back from `now`; day 0 is the latest. */
export function trailingDayTotals(from: Date, now: Date) {
  return prisma.$queryRaw<DayTotal[]>(Prisma.sql`
    SELECT cause_id::text AS id,
      FLOOR(EXTRACT(EPOCH FROM (${now}::timestamptz - created_at)) / ${DAY_SECONDS}::int)::int AS day,
      SUM(amount)::float8 AS total
    FROM (${completedGifts(now, from)}) g
    GROUP BY 1, 2`);
}

/**
 * Money by day since launch for campaigns launched in [from, to). A gift made
 * before the start date counts from day one.
 */
export function launchDayTotals(from: Date, to: Date, days: number) {
  const launched = Prisma.sql`COALESCE(c.start_date, c.created_at)`;
  return prisma.$queryRaw<DayTotal[]>(Prisma.sql`
    SELECT c.id::text AS id,
      GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (g.created_at - ${launched})) / ${DAY_SECONDS}::int))::int AS day,
      SUM(g.amount)::float8 AS total
    FROM causes c
    JOIN (${completedGifts(to)}) g ON g.cause_id = c.id
    WHERE c.status = 'approved' AND c.goal > 0
      AND ${launched} >= ${from} AND ${launched} < ${to}
      AND g.created_at < ${launched} + make_interval(days => ${days}::int)
    GROUP BY 1, 2`);
}

/**
 * For campaigns that ended or received a gift in [since, to): what they had
 * raised by their end date, and when the goal was crossed if that happened in
 * the range. Older money is a plain sum, so the running total only walks the
 * gifts inside the range.
 */
export function lifetimeResults(since: Date, to: Date) {
  return prisma.$queryRaw<LifetimeResult[]>(Prisma.sql`
    WITH recent AS (
      SELECT cause_id, created_at, amount
      FROM (${completedGifts(to, since)}) g
    ), active AS (
      SELECT c.id, c.goal, c.end_date FROM causes c
      WHERE c.status = 'approved' AND c.goal > 0 AND (
        (c.end_date >= ${since} AND c.end_date < ${to})
        OR c.id IN (SELECT cause_id FROM recent))
    ), totals AS (
      SELECT a.id,
        COALESCE(SUM(g.amount) FILTER (WHERE g.created_at < ${since}), 0) AS before,
        COALESCE(SUM(g.amount) FILTER (WHERE g.created_at <= a.end_date), 0) AS by_end
      FROM active a
      LEFT JOIN (${completedGifts(to)}) g ON g.cause_id = a.id
      GROUP BY a.id
    ), running AS (
      SELECT cause_id, created_at,
        SUM(amount) OVER (PARTITION BY cause_id ORDER BY created_at) AS total
      FROM recent
    )
    SELECT a.id::text AS id, t.by_end::float8 AS raised_by_end,
      MIN(r.created_at) FILTER (
        WHERE t.before < a.goal AND t.before + r.total >= a.goal) AS reached_at
    FROM active a
    JOIN totals t ON t.id = a.id
    LEFT JOIN running r ON r.cause_id = a.id
    GROUP BY a.id, t.by_end`);
}
