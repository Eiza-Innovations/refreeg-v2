import { LAGOS_OFFSET_MS } from "@/lib/campaign-analytics/period";
import type {
  AnalyticsPeriod,
  TrendInput,
  TrendPoint,
} from "@/types/campaign-analytics-types";

// Reporting windows are anchored to Lagos wall-clock (WAT, see period.ts);
// these formatters read the same timezone so a row at 23:59 WAT lands in the
// last bucket of its day, not the next one.
const lagosHour = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  hour12: false,
  timeZone: "Africa/Lagos",
});
const lagosDay = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  timeZone: "Africa/Lagos",
});
const lagosMonth = new Intl.DateTimeFormat("en-GB", {
  month: "numeric",
  timeZone: "Africa/Lagos",
});
const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function hourLabel(hour: number) {
  const h = ((hour + 11) % 12) + 1;
  return `${h}${hour < 12 ? "a" : "p"}`;
}

/** Every day of the month is drawn, so day 1 of a month is not one full-width bar. */
function daysInLagosMonth(monthStart: Date) {
  const lagos = new Date(monthStart.getTime() + LAGOS_OFFSET_MS);
  return new Date(
    Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth() + 1, 0),
  ).getUTCDate();
}

/** Buckets rows by hour (day), day (month) or month (year) within the window. */
export function trendSeries(
  rows: TrendInput[],
  period: AnalyticsPeriod,
  from: Date,
  to: Date,
): TrendPoint[] {
  const total =
    period === "day" ? 24 : period === "year" ? 12 : daysInLagosMonth(from);
  const buckets = Array.from({ length: total }, () => ({
    amount: 0,
    count: 0,
  }));

  for (const row of rows) {
    if (row.createdAt < from || row.createdAt >= to) continue;
    const idx =
      period === "day"
        ? Number(lagosHour.format(row.createdAt))
        : period === "year"
          ? Number(lagosMonth.format(row.createdAt)) - 1
          : Number(lagosDay.format(row.createdAt)) - 1;
    if (idx < 0 || idx >= total) continue;
    buckets[idx].amount += row.amount;
    buckets[idx].count += 1;
  }

  return buckets.map((bucket, idx) => ({
    label:
      period === "day"
        ? hourLabel(idx)
        : period === "year"
          ? MONTH_LABELS[idx]
          : `${idx + 1}`,
    amount: bucket.amount,
    count: bucket.count,
  }));
}
