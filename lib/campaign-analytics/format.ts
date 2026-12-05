const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const compactLabel = (value: number) =>
  compact.format(value).replace(/K$/, "k");

export const formatCount = (value: number) => compactLabel(value);

export const formatNairaCompact = (value: number) =>
  `₦${compactLabel(Math.round(value))}`;

export const percentChange = (
  current: number | null,
  previous: number | null,
) =>
  current == null || !previous ? null : ((current - previous) / previous) * 100;

export const signedPercent = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(Math.round(value))}%`;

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
