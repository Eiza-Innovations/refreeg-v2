import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  trailingDayTotals,
  windowTotals,
} from "@/lib/campaign-analytics/gifts";
import { DAY_MS, reportingWindow } from "@/lib/campaign-analytics/period";
import {
  CAMPAIGN_ANALYTICS_TAG,
  ownerName,
  ownerSelect,
} from "@/lib/campaign-analytics/shared";
import {
  forecastFor,
  FORECAST_DAYS,
  perDayIn,
} from "@/lib/campaign-analytics/velocity";
import type {
  AnalyticsPeriod,
  VelocityRow,
} from "@/types/campaign-analytics-types";

const SPARK_DAYS = 14;
const ENDED_LOOKBACK_DAYS = 90;

async function loadVelocity(period: AnalyticsPeriod): Promise<VelocityRow[]> {
  const w = reportingWindow(period);
  const now = Date.now();
  const sparkFrom = new Date(now - SPARK_DAYS * DAY_MS);
  const causes = await prisma.cause.findMany({
    where: {
      status: "approved",
      deleted_at: null,
      goal: { gt: 0 },
      OR: [
        { end_date: null },
        { end_date: { gte: new Date(now - ENDED_LOOKBACK_DAYS * DAY_MS) } },
      ],
    },
    select: {
      id: true,
      title: true,
      category: true,
      goal: true,
      raised: true,
      end_date: true,
      compliance_paused: true,
      start_date: true,
      createdAt: true,
      user: { select: ownerSelect },
    },
  });
  const [totals, dayTotals] = await Promise.all([
    windowTotals(w),
    trailingDayTotals(sparkFrom, new Date(now)),
  ]);
  const sumsById = new Map(totals.map((row) => [row.id, row]));
  const dailyById = new Map<string, number[]>();
  for (const { id, day, total } of dayTotals) {
    const index = SPARK_DAYS - 1 - day;
    if (index < 0) continue;
    const series = dailyById.get(id) ?? Array(SPARK_DAYS).fill(0);
    series[index] += total;
    dailyById.set(id, series);
  }

  return causes
    .map((cause) => {
      const goal = Number(cause.goal);
      const raised = Number(cause.raised ?? 0);
      const launchedAt = cause.start_date ?? cause.createdAt;
      const sum = sumsById.get(cause.id);
      const perDay = perDayIn(
        sum?.current ?? 0,
        launchedAt,
        cause.end_date,
        w.from,
        w.to,
        w.days,
      );
      const previousPerDay = perDayIn(
        sum?.previous ?? 0,
        launchedAt,
        cause.end_date,
        w.previousFrom,
        w.previousTo,
        w.days,
      );
      const series = dailyById.get(cause.id) ?? Array(SPARK_DAYS).fill(0);
      const endsAt = cause.end_date?.getTime() ?? null;
      const ended = endsAt != null && endsAt < now;
      const daysLeft =
        endsAt == null ? null : Math.max(0, Math.ceil((endsAt - now) / DAY_MS));
      const trailingTotal = series.reduce((total, value) => total + value, 0);
      const ageDays = launchedAt
        ? Math.min(
            FORECAST_DAYS,
            Math.max(1, Math.ceil((now - launchedAt.getTime()) / DAY_MS)),
          )
        : FORECAST_DAYS;
      const trailingDaily = trailingTotal / ageDays;
      return {
        id: cause.id,
        title: cause.title,
        owner: ownerName(cause.user),
        category: cause.category,
        state: cause.compliance_paused
          ? ("frozen" as const)
          : ended
            ? ("ended" as const)
            : ("live" as const),
        raised,
        goal,
        perDay,
        previousPerDay,
        daily: series,
        daysLeft,
        ...forecastFor({
          raised,
          goal,
          daysLeft,
          trailingDaily,
          ageDays,
          ended,
        }),
      };
    })
    .sort((a, b) => b.perDay - a.perDay);
}

export const getVelocityData = unstable_cache(
  loadVelocity,
  ["campaign-analytics-velocity"],
  { revalidate: 300, tags: [CAMPAIGN_ANALYTICS_TAG] },
);
