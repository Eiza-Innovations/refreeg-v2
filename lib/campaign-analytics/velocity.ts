import { DAY_MS } from "@/lib/campaign-analytics/period";
import type {
  Gift,
  VelocityForecastInput,
  VelocityForecastResult,
} from "@/types/campaign-analytics-types";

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

export function sumIn(gifts: readonly Gift[], from: Date, to: Date): number {
  return gifts.reduce(
    (sum, gift) =>
      gift.createdAt >= from && gift.createdAt < to ? sum + gift.amount : sum,
    0,
  );
}

export function perDayIn(
  amount: number,
  launchedAt: Date | null,
  endDate: Date | null,
  from: Date,
  to: Date,
  fallbackDays: number,
): number {
  const days = launchedAt
    ? liveDaysIn(launchedAt, endDate, from, to)
    : fallbackDays;
  return days > 0 ? amount / days : 0;
}

export function forecastFor(
  row: VelocityForecastInput,
): VelocityForecastResult {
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
