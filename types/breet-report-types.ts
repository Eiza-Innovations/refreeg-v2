import type { BadgeProps } from "@/components/ui/badge";

export type BreetSettlementStatus =
  | "not_ready"
  | "review_required"
  | "settled"
  | "processing"
  | "failed"
  | "unconfirmed";

export type BreetBadge = { label: string; variant: BadgeProps["variant"] };

export type BreetOrganizerStatus = "paid" | "processing" | "delayed";

export type BreetPageInfo = {
  count: number;
  page: number;
  pageSize: number;
};

/** One crypto donation as the campaign owner sees it. All money is NGN. */
export type BreetOrganizerRow = {
  id: string;
  date: string;
  campaign: string;
  credited: number;
  payout: number | null;
  status: BreetOrganizerStatus;
};

export type BreetOrganizerSummary = {
  raised: number;
  paid: number;
  onTheWay: number;
};

export type BreetOrganizerReport = BreetPageInfo & {
  rows: BreetOrganizerRow[];
  summary: BreetOrganizerSummary;
  cause: { id: string; title: string } | null;
};

/** One deposit in the admin ledger. Money is NGN unless it says USDT. */
export type BreetAdminRow = {
  reference: string;
  campaign: string;
  date: string;
  depositStatus: string;
  settlementStatus: BreetSettlementStatus;
  receivedUsdt: string;
  gross: number;
  credited: number | null;
  charged: number | null;
  breetFee: number | null;
  payout: number | null;
  payoutFee: number | null;
  variance: number | null;
};

export type BreetHealth = {
  environment: string;
  stale: boolean;
  unhealthy: boolean;
  overdueEvents: number;
  pendingEvents: number;
  flagged: number;
  failedSignals: number;
  unlinked: number;
  staleDeposits: number;
  lastRun: string | null;
  lastRunStatus: string;
  lastRunErrors: number;
};

export type BreetAdminSummary = {
  receivedUsdt: number;
  gross: number;
  credited: number;
  paid: number;
};

export type BreetAdminReport = BreetPageInfo & {
  environment: string;
  rows: BreetAdminRow[];
  health: BreetHealth;
  summary: BreetAdminSummary | null;
  withdrawalsNeedingReview: number;
};

export type BreetOrganizerTableProps = {
  report: BreetOrganizerReport;
  path: string;
};

export type BreetAdminTableProps = {
  report: BreetAdminReport;
  path: string;
};

export type BreetSummaryCardsProps = {
  className?: string;
  items: { label: string; value: string; tone?: "default" | "alert" }[];
};

export type BreetAdminOverviewProps = {
  report: BreetAdminReport;
};

export type BreetReportPagerProps = BreetPageInfo & {
  href: (page: number) => string;
};
