import type {
  BreetAdminRow,
  BreetBadge,
  BreetOrganizerStatus,
  BreetSettlementStatus,
} from "@/types/breet-report-types";

export const organizerStatusBadge: Record<BreetOrganizerStatus, BreetBadge> = {
  paid: { label: "Paid", variant: "forest" },
  processing: { label: "Processing", variant: "pending" },
  delayed: { label: "Delayed", variant: "critical" },
};

const settlementBadge: Record<BreetSettlementStatus, BreetBadge> = {
  settled: { label: "Paid", variant: "forest" },
  processing: { label: "Processing", variant: "pending" },
  unconfirmed: { label: "Awaiting payout", variant: "held" },
  failed: { label: "Failed", variant: "critical" },
  review_required: { label: "Review", variant: "critical" },
  not_ready: { label: "Confirming", variant: "held" },
};

const depositBadge: Record<string, BreetBadge> = {
  flagged: { label: "Flagged", variant: "critical" },
  deleted: { label: "Deleted", variant: "critical" },
};

/** Deposits that never completed show their own state; the rest show payout. */
export function adminStatus(
  row: Pick<BreetAdminRow, "depositStatus" | "settlementStatus">,
) {
  return (
    depositBadge[row.depositStatus] ?? settlementBadge[row.settlementStatus]
  );
}
