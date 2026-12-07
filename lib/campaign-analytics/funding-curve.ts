import { DAY_MS } from "@/lib/campaign-analytics/period";
import type { CurveCampaign, DayTotal } from "@/types/campaign-analytics-types";

export const CURVE_DAYS = 30;

/** Average % of goal by day since launch: this period's launches vs earlier ones. */
export function fundingCurve(
  campaigns: CurveCampaign[],
  totals: DayTotal[],
  cohortFrom: Date,
) {
  const now = Date.now();
  const buckets = Array.from({ length: CURVE_DAYS }, () => ({
    cohortSum: 0,
    cohortN: 0,
    avgSum: 0,
    avgN: 0,
  }));

  const money = new Map(totals.map((t) => [`${t.id}:${t.day}`, t.total]));

  for (const { id, goal, launchedAt } of campaigns) {
    const inCohort = launchedAt >= cohortFrom;
    let running = 0;
    for (let day = 0; day < CURVE_DAYS; day++) {
      if (launchedAt.getTime() + day * DAY_MS > now) break;
      running += money.get(`${id}:${day}`) ?? 0;
      const pct = 100 * Math.min(running / goal, 1.5);
      const bucket = buckets[day];
      if (inCohort) {
        bucket.cohortSum += pct;
        bucket.cohortN++;
      } else {
        bucket.avgSum += pct;
        bucket.avgN++;
      }
    }
  }

  return buckets
    .map((b, day) => ({
      day: day + 1,
      cohort: b.cohortN > 0 ? b.cohortSum / b.cohortN : null,
      average: b.avgN > 0 ? b.avgSum / b.avgN : null,
    }))
    .filter((point) => point.cohort !== null || point.average !== null);
}
