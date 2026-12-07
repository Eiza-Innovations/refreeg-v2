import type { ReactNode } from "react";
import type { BadgeProps } from "@/components/ui/badge";
import type {
  AnalyticsActionResult,
  CampaignOverview,
  FunnelStepRow,
} from "@/types/campaign-analytics-types";
import type { VelocityQuery } from "@/lib/schemas/campaign-analytics.schema";

export type KpiCardProps = {
  label: string;
  value: string;
  chip?: string;
  chipVariant?: BadgeProps["variant"];
  /** Change vs last period, in `changeUnit`; shown only when comparing. */
  change?: number | null;
  changeUnit?: "%" | " pts";
  lowerIsBetter?: boolean;
  href?: string;
};

export type FunnelBarsProps = {
  steps: FunnelStepRow[];
  compare: boolean;
  size?: "compact" | "full";
};

export type OverviewKpisProps = {
  data: CampaignOverview | null;
  compare: boolean;
};

export type AnalyticsHeaderProps = {
  crumb?: string;
  title: string;
  description: string;
  onExport?: () => void;
  showPeriod?: boolean;
  action?: ReactNode;
  /** Breadcrumb landing link; defaults to Campaign analytics. Wishlist analytics passes its own. */
  landingHref?: string;
  /** Breadcrumb root label; defaults to "Campaign analytics". */
  crumbRootLabel?: string;
};

export type FundingCurveChartProps = Pick<
  CampaignOverview,
  "curve" | "cohortLabel"
>;

export type VelocityFilterState = Omit<VelocityQuery, "page">;

export type VelocityFiltersProps = {
  filters: VelocityFilterState;
  categories: string[];
  onChange: (key: keyof VelocityFilterState, value: string) => void;
};

export type CsvExportOptions<T> = {
  filename: string;
  headers: string[];
  load: () => Promise<AnalyticsActionResult<{ rows: T[] }>>;
  toRow: (row: T) => (string | number | null)[];
};
