import { createColumnHelper } from "@tanstack/react-table";
import { formatNaira } from "@/components/giving/format";
import { Badge } from "@/components/ui/badge";
import { Small, Span } from "@/components/marketing/Typography";
import type { DataTableFeatures } from "@/components/ui/data-table-features";
import { formatDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import {
  adminStatus,
  organizerStatusBadge,
} from "@/lib/payments/breet-report-labels";
import { formatUsdt } from "@/lib/payments/breet-format";
import type {
  BreetAdminRow,
  BreetOrganizerRow,
} from "@/types/breet-report-types";

const organizerColumn = createColumnHelper<
  DataTableFeatures,
  BreetOrganizerRow
>();
const adminColumn = createColumnHelper<DataTableFeatures, BreetAdminRow>();

const dash = <Span className="text-ink/40">—</Span>;
const money = (value: number | null) =>
  value === null ? (
    dash
  ) : (
    <Span className="tabular-nums">{formatNaira(value)}</Span>
  );

export const organizerBreetColumns = [
  organizerColumn.display({
    id: "date",
    header: "Date",
    cell: ({ row }) => (
      <Span className="whitespace-nowrap text-ink/70">
        {formatDate(row.original.date)}
      </Span>
    ),
  }),
  organizerColumn.display({
    id: "campaign",
    header: "Campaign",
    cell: ({ row }) => (
      <Span className="block max-w-64 truncate font-medium">
        {row.original.campaign}
      </Span>
    ),
  }),
  organizerColumn.display({
    id: "credited",
    header: "Donation",
    cell: ({ row }) => money(row.original.credited),
  }),
  organizerColumn.display({
    id: "payout",
    header: "Paid to bank",
    cell: ({ row }) => money(row.original.payout),
  }),
  organizerColumn.display({
    id: "status",
    header: "Status",
    cell: ({ row }) => {
      const { label, variant } = organizerStatusBadge[row.original.status];
      return <Badge variant={variant}>{label}</Badge>;
    },
  }),
];

export const adminBreetColumns = [
  adminColumn.display({
    id: "deposit",
    header: "Deposit",
    cell: ({ row }) => (
      <>
        <Span className="block max-w-56 truncate font-medium">
          {row.original.campaign}
        </Span>
        <Small className="text-ink/60">
          <Span className="font-mono">
            {row.original.reference.slice(0, 8)}
          </Span>
          {" · "}
          {formatDate(row.original.date)}
        </Small>
      </>
    ),
  }),
  adminColumn.display({
    id: "received",
    header: "Received",
    cell: ({ row }) => (
      <>
        <Span className="block tabular-nums">
          {formatUsdt(row.original.receivedUsdt)} USDT
        </Span>
        <Small className="tabular-nums text-ink/60">
          {formatNaira(row.original.gross)}
        </Small>
      </>
    ),
  }),
  adminColumn.display({
    id: "credited",
    header: "Credited",
    cell: ({ row }) => money(row.original.credited),
  }),
  adminColumn.display({
    id: "fees",
    header: "Fees",
    cell: ({ row }) => (
      <>
        <Span className="block">{money(row.original.charged)}</Span>
        {row.original.breetFee !== null && (
          <Small className="tabular-nums text-ink/60">
            Breet {formatNaira(row.original.breetFee)}
            {row.original.payoutFee
              ? ` · Payout ${formatNaira(row.original.payoutFee)}`
              : ""}
          </Small>
        )}
      </>
    ),
  }),
  adminColumn.display({
    id: "payout",
    header: "Paid out",
    cell: ({ row }) => {
      const { variance } = row.original;
      return (
        <>
          <Span className="block">{money(row.original.payout)}</Span>
          {variance !== null && variance !== 0 && (
            <Small
              className={cn(
                "tabular-nums",
                variance < 0 ? "text-rust" : "text-forest",
              )}
            >
              {variance < 0 ? "−" : "+"}
              {formatNaira(Math.abs(variance))} vs credited
            </Small>
          )}
        </>
      );
    },
  }),
  adminColumn.display({
    id: "status",
    header: "Status",
    cell: ({ row }) => {
      const { label, variant } = adminStatus(row.original);
      return <Badge variant={variant}>{label}</Badge>;
    },
  }),
];
