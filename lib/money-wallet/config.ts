/** Off until Paystack approves holding creator funds. */
export const isMoneyWalletEnabled =
  process.env.NEXT_PUBLIC_MONEY_WALLET_ENABLED === "true";

/** New campaign charges stay with RefreeG and are owed to the creator's wallet. */
export const settlesToWallet = (causeId?: string | null) =>
  isMoneyWalletEnabled && Boolean(causeId);

/** How long a donation waits for Paystack to settle before it can be withdrawn. */
export const HOLD_HOURS = Number(process.env.MONEY_WALLET_HOLD_HOURS ?? 48);

export const MIN_PAYOUT_KOBO = 100_00;
