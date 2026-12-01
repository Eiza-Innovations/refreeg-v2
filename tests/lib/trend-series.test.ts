import { lagosDay } from "@/lib/campaign-analytics/period";
import { trendSeries } from "@/lib/campaign-analytics/trend-series";

describe("lagosDay", () => {
  it("rolls to the next Lagos date an hour before UTC midnight", () => {
    const lateUtc = new Date("2026-12-01T23:30:00Z");
    expect(lagosDay(lateUtc).toISOString()).toBe("2026-12-02T00:00:00.000Z");
  });

  it("offsets by whole days", () => {
    const now = new Date("2026-12-01T10:00:00Z");
    expect(lagosDay(now, -6).toISOString()).toBe("2026-11-25T00:00:00.000Z");
  });
});

describe("trendSeries", () => {
  const from = new Date("2026-11-30T23:00:00Z"); // 1 Dec 00:00 WAT
  const to = new Date("2026-12-01T23:00:00Z");

  it("buckets a day window by Lagos hour", () => {
    const series = trendSeries(
      [
        { createdAt: new Date("2026-11-30T23:10:00Z"), amount: 1 },
        { createdAt: new Date("2026-12-01T08:00:00Z"), amount: 1 },
        { createdAt: new Date("2026-12-01T08:30:00Z"), amount: 1 },
      ],
      "day",
      from,
      to,
    );
    expect(series).toHaveLength(24);
    expect(series[0]).toEqual({ label: "12a", amount: 1, count: 1 });
    expect(series[9]).toEqual({ label: "9a", amount: 2, count: 2 });
  });

  it("skips rows outside the window", () => {
    const series = trendSeries(
      [{ createdAt: new Date("2026-12-02T00:00:00Z"), amount: 5 }],
      "day",
      from,
      to,
    );
    expect(series.every((point) => point.count === 0)).toBe(true);
  });

  it("draws every day of the month even on the 1st", () => {
    const series = trendSeries(
      [{ createdAt: new Date("2026-12-01T09:00:00Z"), amount: 1 }],
      "month",
      from,
      to,
    );
    expect(series).toHaveLength(31);
    expect(series[0]).toEqual({ label: "1", amount: 1, count: 1 });
  });

  it("labels a year window by month", () => {
    const series = trendSeries(
      [{ createdAt: new Date("2026-03-15T12:00:00Z"), amount: 1 }],
      "year",
      new Date("2025-12-31T23:00:00Z"),
      to,
    );
    expect(series).toHaveLength(12);
    expect(series[2]).toEqual({ label: "Mar", amount: 1, count: 1 });
  });
});
