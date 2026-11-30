/** What "waiting for review" means per queue; shared by the sidebar badges and the overview. */
export const reviewQueueWhere = {
  campaigns: { status: "pending" },
  kyc: { status: { in: ["pending", "in_progress"] } },
  receipts: { status: "pending" },
  petitions: { status: "pending" },
  reports: { status: "pending" },
  // Wishlists don't queue for review; the badge tracks live wishlists.
  wishlists: { status: "active" },
};

export function isPendingReviewStatus(status?: string | null): boolean {
  return status === "pending" || status === "pending edit";
}

export function getReviewStatusBadgeVariant(
  status?: string | null,
): "default" | "secondary" | "outline" | "destructive" {
  if (status === "approved") return "default";
  if (status === "pending") return "secondary";
  if (status === "pending edit") return "outline";
  return "destructive";
}
