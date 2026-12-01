import type { adminBreetReport } from "@/lib/payments/breet-report";

type AdminBreetReport = Awaited<ReturnType<typeof adminBreetReport>>;
type AdminBreetReportRow = AdminBreetReport["rows"][number];

export type BreetReport = Pick<
  AdminBreetReport,
  "count" | "page" | "pageSize" | "environment"
> & {
  rows: Array<
    Omit<
      AdminBreetReportRow,
      "feeUsd" | "flagFeeUsd" | "markupPercent" | "payoutFee" | "gross"
    > &
      Partial<
        Pick<
          AdminBreetReportRow,
          "feeUsd" | "flagFeeUsd" | "markupPercent" | "payoutFee" | "gross"
        >
      >
  >;
};

export type BreetReportTableProps = {
  report: BreetReport;
  path: string;
  admin?: boolean;
};

export type BreetReportRow = BreetReport["rows"][number];

export type BreetSettlementStatus =
  | "not_ready"
  | "review_required"
  | "settled"
  | "processing"
  | "failed"
  | "unconfirmed";
