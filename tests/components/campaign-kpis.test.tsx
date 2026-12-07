import { render, screen } from "@testing-library/react";
import { ForecastBadge } from "@/components/admin/campaign-analytics/ForecastBadge";
import { OverviewKpis } from "@/components/admin/campaign-analytics/OverviewKpis";
import type {
  CampaignOverview,
  VelocityRow,
} from "@/types/campaign-analytics-types";

const data: CampaignOverview = {
  successRate: { value: 30, previous: 20 },
  velocityPerDay: { value: null, previous: null },
  daysToGoal: { value: 12, previous: 9 },
  highRiskCount: 0,
  curve: [],
  cohortLabel: "November",
};

it("shows success rate change in points and the days difference", () => {
  render(<OverviewKpis data={data} compare />);
  expect(screen.getByText("+10 pts vs last period")).toBeInTheDocument();
  expect(screen.getByText("+3 days")).toBeInTheDocument();
});

it("shows no comparison when compare is off", () => {
  render(<OverviewKpis data={data} compare={false} />);
  expect(screen.queryByText(/vs last period/)).not.toBeInTheDocument();
  expect(screen.queryByText("+3 days")).not.toBeInTheDocument();
});

const row: VelocityRow = {
  id: "c1",
  title: "Help",
  owner: "Ada",
  category: "medical",
  state: "live",
  raised: 100,
  goal: 200,
  perDay: 0,
  previousPerDay: 0,
  daily: [],
  daysLeft: 10,
  forecast: "open",
  shortBy: 0,
};

it.each<[Partial<VelocityRow>, string]>([
  [{}, "Too early"],
  [{ daysLeft: null }, "No end date"],
  [{ forecast: "will-hit" }, "Will hit goal"],
  [{ forecast: "will-hit", raised: 200 }, "Goal reached"],
  [{ forecast: "short", shortBy: 100 }, "Short ₦100"],
  [{ forecast: "short", shortBy: 100, state: "ended" }, "Missed by ₦100"],
])("labels the forecast %o as %s", (overrides, label) => {
  render(<ForecastBadge row={{ ...row, ...overrides }} />);
  expect(screen.getByText(label)).toBeInTheDocument();
});
