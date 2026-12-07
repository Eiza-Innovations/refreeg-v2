import {
  fraudRiskPage,
  velocityPage,
  VELOCITY_PAGE_SIZE,
} from "@/lib/campaign-analytics/paging";
import { velocityQuerySchema } from "@/lib/schemas/campaign-analytics.schema";
import type { RiskRow, VelocityRow } from "@/types/campaign-analytics-types";

const rows = Array.from(
  { length: 20 },
  (_, index) =>
    ({
      id: `c${index}`,
      title: `Cause ${index}`,
      owner: "Ada",
      category: index < 10 ? "medical" : "school",
      state: "live",
      forecast: "open",
    }) as VelocityRow,
);
const query = {
  search: "",
  category: "all",
  forecast: "all",
  state: "live",
  page: 0,
} as const;

it("returns one page with the full match count and every category", () => {
  const result = velocityPage(rows, { ...query, category: "school", page: 1 });
  expect(result.rows.map((row) => row.id)).toEqual(["c18", "c19"]);
  expect(result.total).toBe(10);
  expect(result.categories).toEqual(["medical", "school"]);
});

it("searches before paging and clamps a page past the end", () => {
  const result = velocityPage(rows, { ...query, search: "cause 7", page: 9 });
  expect(result.page).toBe(0);
  expect(result.rows).toHaveLength(1);
});

it("returns every match for an export", () => {
  const result = velocityPage(rows, { ...query, page: null });
  expect(result.rows.length).toBeGreaterThan(VELOCITY_PAGE_SIZE);
});

it("counts high risk across all pages, not just the one shown", () => {
  const risky = Array.from(
    { length: 12 },
    (_, index) =>
      ({ id: `r${index}`, score: 80, frozen: index === 11 }) as RiskRow,
  );
  const result = fraudRiskPage(
    { rows: risky, scored: 40, confirmedThisMonth: 0 },
    0,
  );
  expect(result).toMatchObject({ total: 12, high: 12, highPaused: 1 });
  expect(result.rows).toHaveLength(10);
});

it("rejects a negative page", () => {
  expect(velocityQuerySchema.safeParse({ ...query, page: -1 }).success).toBe(
    false,
  );
});
