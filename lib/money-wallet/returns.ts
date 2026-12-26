import type {
  PaystackDispute,
  PaystackRefund,
} from "@/types/money-wallet-types";

/**
 * How much of a donation the creator must not keep, from everything Paystack
 * says about its charge. A dispute holds the money until RefreeG wins it. An
 * accepted dispute also shows up as a refund, so the larger of the two counts.
 */
export function koboToReturn(
  creditedKobo: number,
  refunds: PaystackRefund[],
  disputes: PaystackDispute[],
) {
  const refunded = refunds
    .filter(({ status }) => status !== "failed")
    .reduce((total, { amount }) => total + Number(amount), 0);
  const disputed = disputes
    .filter(
      ({ status, resolution }) =>
        !(status === "resolved" && resolution === "declined"),
    )
    .reduce(
      (total, dispute) => total + Number(dispute.refund_amount || creditedKobo),
      0,
    );
  return Math.min(creditedKobo, Math.max(refunded, disputed));
}
