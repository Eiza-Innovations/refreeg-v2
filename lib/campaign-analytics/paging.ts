import { RISK_HIGH } from "@/lib/campaign-analytics/risk-levels";
import type {
  FraudRiskPage,
  FraudRiskReport,
  VelocityPage,
  VelocityRow,
} from "@/types/campaign-analytics-types";
import type { VelocityQuery } from "@/lib/schemas/campaign-analytics.schema";

export const VELOCITY_PAGE_SIZE = 8;
export const RISK_PAGE_SIZE = 10;

/** One page of rows; a null page means every row, for exports. */
function paginate<T>(rows: T[], page: number | null, size: number) {
  if (page === null) return { rows, page: 0, total: rows.length };
  const last = Math.max(0, Math.ceil(rows.length / size) - 1);
  const current = Math.min(page, last);
  return {
    rows: rows.slice(current * size, (current + 1) * size),
    page: current,
    total: rows.length,
  };
}

export function velocityPage(
  all: VelocityRow[],
  { search, category, forecast, state, page }: VelocityQuery,
): VelocityPage {
  const needle = search.trim().toLowerCase();
  const matches = all.filter(
    (row) =>
      row.state === state &&
      (category === "all" || row.category === category) &&
      (forecast === "all" || row.forecast === forecast) &&
      (!needle || `${row.title} ${row.owner}`.toLowerCase().includes(needle)),
  );
  return {
    ...paginate(matches, page, VELOCITY_PAGE_SIZE),
    categories: [...new Set(all.map((row) => row.category))].sort(),
  };
}

export function fraudRiskPage(
  { rows, scored, confirmedThisMonth }: FraudRiskReport,
  page: number | null,
): FraudRiskPage {
  const high = rows.filter((row) => row.score >= RISK_HIGH);
  return {
    ...paginate(rows, page, RISK_PAGE_SIZE),
    scored,
    confirmedThisMonth,
    high: high.length,
    highPaused: high.filter((row) => row.frozen).length,
  };
}
