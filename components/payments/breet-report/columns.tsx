import { createColumnHelper } from "@tanstack/react-table";
import { Small, Span } from "@/components/marketing/Typography";
import type { DataTableFeatures } from "@/components/ui/data-table-features";
import type { BreetReportRow } from "@/types/breet-report-types";

const column = createColumnHelper<DataTableFeatures, BreetReportRow>();
const valueColumn = (id: keyof BreetReportRow, header: string) =>
  column.display({
    id,
    header,
    cell: ({ row }) => row.original[id] ?? "Not reported",
  });

const settlementLabels = {
  settled: "Paid to bank",
  unconfirmed: "Awaiting bank payment",
  not_ready: "Awaiting donation",
  processing: "Processing",
  failed: "Payment unsuccessful",
  review_required: "Under review",
} satisfies Record<BreetReportRow["settlementStatus"], string>;

const campaignColumns = [
  column.display({
    id: "campaign",
    header: "Reference / campaign",
    cell: ({ row }) => (
      <>
        <Span className="block font-medium">{row.original.campaign}</Span>
        <Small className="text-ink/60">{row.original.reference}</Small>
      </>
    ),
  }),
  valueColumn("received", "USDT received"),
  valueColumn("donationValue", "Donation value (NGN)"),
];

const conversionColumns = [
  valueColumn("gross", "Gross NGN"),
  valueColumn("feeUsd", "Breet fee USD"),
  valueColumn("flagFeeUsd", "Resolution fee USD"),
];

const settlementColumns = [
  valueColumn("depositStatus", "Donation status"),
  column.display({
    id: "settlementStatus",
    header: "Bank payment",
    cell: ({ row }) => {
      const status = row.original.settlementStatus;
      return (
        <Span
          className={
            status === "settled"
              ? "text-forest"
              : ["failed", "review_required"].includes(status)
                ? "text-rust"
                : undefined
          }
        >
          {settlementLabels[status]}
        </Span>
      );
    },
  }),
  valueColumn("payout", "Paid to bank (NGN)"),
];

export const organizerBreetColumns = [...campaignColumns, ...settlementColumns];
export const adminBreetColumns = [
  ...campaignColumns,
  ...conversionColumns,
  ...settlementColumns,
  valueColumn("payoutFee", "Withdrawal fee NGN"),
];
