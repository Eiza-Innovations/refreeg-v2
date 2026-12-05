import { DAY_MS } from "@/lib/campaign-analytics/period";
import type { VelocityForecast } from "@/types/campaign-analytics-types";

export const FORECAST_DAYS = 14;

export function liveDaysIn(
  launchedAt: Date,
  endDate: Date | null,
  from: Date,
  to: Date,
): number {
  const start = Math.max(launchedAt.getTime(), from.getTime());
  const end = endDate
    ? Math.min(endDate.getTime(), to.getTime())
    : to.getTime();
  return Math.max(0, Math.ceil((end - start) / DAY_MS));
}

export function forecastFor(row: {
  raised: number;
  goal: number;
  daysLeft: number | null;
  trailingDaily: number;
  ageDays: number;
}): { forecast: VelocityForecast; shortBy: number } {
  if (row.raised >= row.goal) return { forecast: "will-hit", shortBy: 0 };
  if (row.daysLeft == null) return { forecast: "open", shortBy: 0 };
  if (row.trailingDaily <= 0) {
    return row.ageDays < FORECAST_DAYS
      ? { forecast: "open", shortBy: 0 }
      : { forecast: "stalled", shortBy: 0 };
  }
  const shortBy = row.goal - (row.raised + row.trailingDaily * row.daysLeft);
  return shortBy <= 0
    ? { forecast: "will-hit", shortBy: 0 }
    : { forecast: "short", shortBy };
}
