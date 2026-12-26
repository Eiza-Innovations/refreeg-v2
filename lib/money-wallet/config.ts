/** Off until Paystack approves holding creator funds. */
export const isMoneyWalletEnabled =
  process.env.NEXT_PUBLIC_MONEY_WALLET_ENABLED === "true";
