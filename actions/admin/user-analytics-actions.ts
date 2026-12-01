"use server";

import { unstable_cache } from "next/cache";
import { Prisma } from "@prisma/client";
import { runReport } from "@/lib/campaign-analytics/run-report";
import { prisma } from "@/lib/prisma";
import { lagosDay, reportingWindow } from "@/lib/campaign-analytics/period";
import { trendSeries } from "@/lib/campaign-analytics/trend-series";
import type { AnalyticsPeriod } from "@/types/campaign-analytics-types";
import type { UserAnalyticsOverview } from "@/types/user-analytics-types";

const ACTIVE_WINDOW_DAYS = 7;

/**
 * Distinct users seen in [from, to) on a day after the one they signed up,
 * so a sign-up alone does not count as active. Both bounds are Lagos dates.
 */
async function countActiveUsers(from: Date, to: Date) {
  const [row] = await prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
    SELECT COUNT(DISTINCT a.user_id)::int AS count
    FROM "public"."user_daily_activity" a
    JOIN "public"."profiles" p ON p.id = a.user_id
    WHERE a.day >= ${from}::date
      AND a.day < ${to}::date
      AND a.day > (p.created_at AT TIME ZONE 'Africa/Lagos')::date
  `);
  return row?.count ?? 0;
}

async function loadOverview(
  period: AnalyticsPeriod,
): Promise<UserAnalyticsOverview> {
  const w = reportingWindow(period);
  const now = new Date();
  const tomorrow = lagosDay(now, 1);
  const weekStart = lagosDay(now, 1 - ACTIVE_WINDOW_DAYS);
  const previousWeekStart = lagosDay(now, 1 - 2 * ACTIVE_WINDOW_DAYS);

  const [
    signups,
    previousSignups,
    totalUsers,
    usersAtPeriodStart,
    blockedUsers,
    activeNow,
    activeBefore,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { createdAt: { gte: w.from, lt: w.to } },
      select: { createdAt: true },
    }),
    prisma.user.count({
      where: { createdAt: { gte: w.previousFrom, lt: w.previousTo } },
    }),
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { lt: w.from } } }),
    prisma.user.count({ where: { isBlocked: true } }),
    countActiveUsers(weekStart, tomorrow),
    countActiveUsers(previousWeekStart, weekStart),
  ]);

  return {
    totalUsers,
    usersAtPeriodStart,
    blockedUsers,
    activeUsers: { value: activeNow, previous: activeBefore },
    newUsers: { value: signups.length, previous: previousSignups },
    series: trendSeries(
      signups.map((row) => ({ createdAt: row.createdAt, amount: 1 })),
      period,
      w.from,
      w.to,
    ),
    cohortLabel: w.label,
  };
}

const getUserOverviewData = unstable_cache(
  loadOverview,
  ["user-analytics-overview"],
  { revalidate: 300, tags: ["user-analytics"] },
);

export async function getUserAnalytics(period: AnalyticsPeriod) {
  return runReport("User analytics", period, () => getUserOverviewData(period));
}
