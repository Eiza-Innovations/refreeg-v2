"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { Span } from "@/components/marketing/Typography";
import { Chip } from "@/components/admin/workspace/chip";
import type { DataTableFeatures } from "@/components/ui/data-table-features";
import { formatDate } from "@/lib/format-date";
import { formatCoins } from "@/lib/rewards/eiza-supply-math";
import type {
  EizaSupplyChange,
  EizaSupplyStatus,
} from "@/types/eiza-supply-types";
import type { Tone } from "@/components/admin/workspace/types";

const columnHelper = createColumnHelper<DataTableFeatures, EizaSupplyChange>();

const statusChip: Record<EizaSupplyStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending approval", tone: "gold" },
  approved: { label: "Done", tone: "green" },
  rejected: { label: "Rejected", tone: "red" },
};

export const signedAmount = (change: EizaSupplyChange) =>
  `${change.action === "mint" ? "+" : "−"} ${formatCoins(change.amount)}`;

export const approvedByLabel = (change: EizaSupplyChange) =>
  ({ pending: "Waiting", approved: change.approver, rejected: "" })[
    change.status
  ];

export const supplyChangeColumns = columnHelper.columns([
  columnHelper.accessor("createdAt", {
    header: "Date",
    cell: ({ getValue }) => formatDate(getValue()),
  }),
  columnHelper.accessor("action", {
    header: "Action",
    cell: ({ getValue }) => (getValue() === "mint" ? "Mint" : "Burn"),
  }),
  columnHelper.display({
    id: "amount",
    header: "Amount",
    cell: ({ row }) => (
      <Span className="tabular-nums">{signedAmount(row.original)}</Span>
    ),
  }),
  columnHelper.accessor("reason", { header: "Reason" }),
  columnHelper.accessor("requestedBy", { header: "Requested by" }),
  columnHelper.display({
    id: "approvedBy",
    header: "Approved by",
    cell: ({ row }) => approvedByLabel(row.original),
  }),
  columnHelper.accessor("status", {
    header: "Status",
    cell: ({ getValue }) => (
      <Chip tone={statusChip[getValue()].tone}>
        {statusChip[getValue()].label}
      </Chip>
    ),
  }),
]);

export const supplyStatusLabel = (status: EizaSupplyStatus) =>
  statusChip[status].label;
