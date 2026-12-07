const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export const formatCount = (value: number) =>
  compact.format(value).replace(/K$/, "k");

export const formatNairaCompact = (value: number) =>
  `₦${formatCount(Math.round(value))}`;

export const percentChange = (
  current: number | null,
  previous: number | null,
) =>
  current == null || !previous ? null : ((current - previous) / previous) * 100;

export const signedChange = (value: number, unit: string) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(Math.round(value))}${unit}`;

export const signedPercent = (value: number) => signedChange(value, "%");

export const formatHours = (hours: number | null) =>
  hours == null
    ? "—"
    : hours < 1
      ? "<1h"
      : hours < 48
        ? `${Math.round(hours)}h`
        : `${(hours / 24).toFixed(1)}d`;

export const periodBucketName = {
  day: "hour",
  month: "day",
  year: "month",
} as const;
