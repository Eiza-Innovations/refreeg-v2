import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  CURVE_DAYS,
  fundingCurve,
} from "@/lib/campaign-analytics/funding-curve";
import {
  launchDayTotals,
  lifetimeResults,
  windowTotals,
} from "@/lib/campaign-analytics/gifts";
import { DAY_MS, reportingWindow } from "@/lib/campaign-analytics/period";
import { CAMPAIGN_ANALYTICS_TAG } from "@/lib/campaign-analytics/shared";
import { perDayIn } from "@/lib/campaign-analytics/velocity";
import type {
  AnalyticsPeriod,
  CampaignOverview,
  CurveCampaign,
} from "@/types/campaign-analytics-types";

const median = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
};

const rate = (hit: number, ended: number) =>
  ended > 0 ? (100 * hit) / ended : null;

async function loadOverview(
  period: AnalyticsPeriod,
): Promise<Omit<CampaignOverview, "highRiskCount">> {
  const w = reportingWindow(period);
  const yearBefore = new Date(w.from.getTime() - 365 * DAY_MS);
  const causes = await prisma.cause.findMany({
    where: { status: "approved", goal: { gt: 0 } },
    select: {
      id: true,
      goal: true,
      createdAt: true,
      start_date: true,
      end_date: true,
    },
  });
  const [totals, launchTotals, lifetime] = await Promise.all([
    windowTotals(w),
    launchDayTotals(yearBefore, w.to, CURVE_DAYS),
    lifetimeResults(w.previousFrom, w.to),
  ]);
  const totalsById = new Map(totals.map((row) => [row.id, row]));
  const lifetimeById = new Map(lifetime.map((row) => [row.id, row]));

  const current = { from: w.from, to: w.to, ended: 0, hit: 0 };
  const previous = { from: w.previousFrom, to: w.previousTo, ended: 0, hit: 0 };
  const velocities = { current: [] as number[], previous: [] as number[] };
  const daysToGoal = { current: [] as number[], previous: [] as number[] };
  const curveCampaigns: CurveCampaign[] = [];
  const windows = [
    ["current", current],
    ["previous", previous],
  ] as const;

  for (const c of causes) {
    const goal = Number(c.goal);
    const launchedAt = c.start_date ?? c.createdAt;
    if (!launchedAt || launchedAt >= w.to) continue;

    const result = lifetimeById.get(c.id);
    for (const [key, window] of windows) {
      const within = (date: Date | null | undefined) =>
        !!date && date >= window.from && date < window.to;

      if (within(c.end_date)) {
        window.ended++;
        if ((result?.raised_by_end ?? 0) >= goal) window.hit++;
      }
      const perDay = perDayIn(
        totalsById.get(c.id)?.[key] ?? 0,
        launchedAt,
        c.end_date,
        window.from,
        window.to,
        w.days,
      );
      if (perDay > 0) velocities[key].push(perDay);
      if (result?.reached_at && within(result.reached_at)) {
        daysToGoal[key].push(
          Math.max(
            0,
            (result.reached_at.getTime() - launchedAt.getTime()) / DAY_MS,
          ),
        );
      }
    }
    // The curve compares against the last 12 months of launches only.
    if (launchedAt >= yearBefore) {
      curveCampaigns.push({ id: c.id, goal, launchedAt });
    }
  }

  return {
    successRate: {
      value: rate(current.hit, current.ended),
      previous: rate(previous.hit, previous.ended),
    },
    velocityPerDay: {
      value: median(velocities.current),
      previous: median(velocities.previous),
    },
    daysToGoal: {
      value: median(daysToGoal.current),
      previous: median(daysToGoal.previous),
    },
    curve: fundingCurve(curveCampaigns, launchTotals, w.from),
    cohortLabel: w.label,
  };
}

export const getCampaignOverviewData = unstable_cache(
  loadOverview,
  ["campaign-analytics-overview"],
  { revalidate: 300, tags: [CAMPAIGN_ANALYTICS_TAG] },
);
