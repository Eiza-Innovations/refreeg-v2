import type { BreetSettlementStatus } from "@/types/breet-report-types";

export function settlementStatus(
  deposit: { status: string; settlementFailedAt: Date | null },
  attempts: { status: string }[],
): BreetSettlementStatus {
  if (deposit.status !== "completed") return "not_ready";
  const processing = attempts.some(
    ({ status }) => status === "pending" || status === "processing",
  );
  const completed = attempts.filter((a) => a.status === "completed").length;
  if (completed > 1 || (completed && processing)) return "review_required";
  if (completed === 1) return "settled";
  if (processing) return "processing";
  if (
    deposit.settlementFailedAt ||
    attempts.some((a) => ["reversed", "rejected"].includes(a.status))
  )
    return "failed";
  return "unconfirmed";
}
