export type AnalyticsPeriod = "day" | "month" | "year";

export type Kpi = { value: number | null; previous: number | null };

/** One bar in a period trend chart: an hour, day or month bucket. */
export type TrendPoint = {
  label: string;
  amount: number;
  count: number;
};

/** A dated row to bucket into a trend; amount is 1 when only counting. */
export type TrendInput = { createdAt: Date; amount: number };

export type TrendBarChartProps = {
  series: TrendPoint[];
  /** Which value sets bar height. */
  measure: "amount" | "count";
  ariaLabel: string;
  /** Tooltip text after the bucket label. */
  hint: (point: TrendPoint) => string;
};

export type CampaignOverview = {
  successRate: Kpi;
  velocityPerDay: Kpi;
  daysToGoal: Kpi;
  highRiskCount: number;
  curve: { day: number; cohort: number | null; average: number | null }[];
  cohortLabel: string;
};

export type FunnelStep = "view" | "give" | "amount" | "payment" | "paid";

export type FunnelStepRow = {
  step: FunnelStep;
  sessions: number;
  previous: number;
};

export type LeaveReasonRow = { reason: string; sessions: number };

export type FunnelSegmentRow = {
  segment: string;
  step: FunnelStep;
  dropVsAverage: number;
};

export type DropOffReport = {
  steps: FunnelStepRow[];
  reasons: LeaveReasonRow[];
  segments: FunnelSegmentRow[];
};

export type VelocityForecast = "will-hit" | "short" | "stalled" | "open";

export type VelocityRow = {
  id: string;
  title: string;
  owner: string;
  category: string;
  state: "live" | "frozen" | "ended";
  raised: number;
  goal: number;
  perDay: number;
  previousPerDay: number;
  daily: number[];
  daysLeft: number | null;
  forecast: VelocityForecast;
  shortBy: number;
};

export type RiskSignal = {
  key: string;
  label: string;
  weight: number;
  detail: string;
};

export type RiskSuggestion = "take-down" | "freeze" | "review" | "watch";

export type RiskRow = {
  id: string;
  title: string;
  owner: string;
  score: number;
  suggestion: RiskSuggestion;
  signals: RiskSignal[];
  raised: number;
  donors: number;
  frozen: boolean;
  frozenAt: string | null;
};

export type FraudRiskReport = {
  rows: RiskRow[];
  scored: number;
  confirmedThisMonth: number;
};

export type SegmentCounts = Record<FunnelStep, number>;

export type SegmentRow = SegmentCounts & {
  device: string | null;
  big_gift: boolean | null;
  first_time: boolean | null;
  no_photo: boolean;
};

export type ReportingWindow = {
  from: Date;
  to: Date;
  previousFrom: Date;
  previousTo: Date;
  days: number;
  label: string;
};

export type WindowTotal = { id: string; current: number; previous: number };

export type DayTotal = { id: string; day: number; total: number };

export type DonorStats = {
  id: string;
  donors: number;
  total: number;
  top: number;
  own: number;
  early: number;
};

export type VelocityForecastInput = {
  raised: number;
  goal: number;
  daysLeft: number | null;
  trailingDaily: number;
  ageDays: number;
  ended?: boolean;
};

export type VelocityForecastResult = {
  forecast: VelocityForecast;
  shortBy: number;
};

export type SkeletonTableProps = { columns?: number; rows?: number };

export type AnalyticsActionResult<T> = { data: T | null; error: string | null };

export type AnalyticsRetryErrorProps = {
  error: string;
  onRetry: () => void;
  title: string;
  className?: string;
};

export type DropOffBodyProps = {
  report: DropOffReport | null;
  error: string | null;
  compare: boolean;
  onRetry: () => void;
};

export type LifetimeResult = {
  id: string;
  raised_by_end: number;
  reached_at: Date | null;
};

export type CurveCampaign = { id: string; goal: number; launchedAt: Date };

export type FunnelVisitGroup = {
  depth: number;
  device: string | null;
  big_gift: boolean;
  first_time: boolean;
  no_photo: boolean;
  reason: string | null;
  visits: number;
};

export type RiskFacts = {
  accountName: string | null;
  fullName: string;
  nameShared: boolean;
  isBlocked: boolean;
  goal: number;
  accountAgeDays: number;
  donorCount: number;
  topShare: number;
  creatorTotal: number;
  firstTwoDays: number;
  imageTwin: string | undefined;
  storyTwin: string | undefined;
  removals: number;
  rejectedReceipts: number;
  hasKyc: boolean;
};

type ReportPage<T> = { rows: T[]; page: number; total: number };

export type VelocityPage = ReportPage<VelocityRow> & { categories: string[] };

export type FraudRiskPage = ReportPage<RiskRow> & {
  scored: number;
  confirmedThisMonth: number;
  high: number;
  highPaused: number;
};
