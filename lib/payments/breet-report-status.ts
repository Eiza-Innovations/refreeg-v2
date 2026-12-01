/** A payout attempt is not a payment receipt. Never infer settlement from a trade. */
export function settlementStatus(
  deposit: { status: string; settlementFailedAt: Date | null },
  attempts: { status: string }[],
) {
  if (deposit.status !== "completed") return "not_ready";
  const completed = attempts.filter((a) => a.status === "completed").length;
  if (
    completed > 1 ||
    (completed &&
      attempts.some((a) => ["pending", "processing"].includes(a.status)))
  )
    return "review_required";
  if (completed === 1) return "settled";
  if (attempts.some((a) => ["pending", "processing"].includes(a.status)))
    return "processing";
  if (
    deposit.settlementFailedAt ||
    attempts.some((a) => ["reversed", "rejected"].includes(a.status))
  )
    return "failed";
  return "unconfirmed";
}
