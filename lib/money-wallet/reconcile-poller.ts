import { startCronPoller } from "@/lib/cron-poller";
import { isMoneyWalletEnabled } from "@/lib/money-wallet/config";

export const WALLET_POLL_MS = 15 * 60_000;

/** Safe on several instances: every change the job makes is conditional. */
export function startWalletPoller() {
  if (!isMoneyWalletEnabled) return;
  startCronPoller({
    name: "wallet",
    path: "/api/cron/wallet-reconcile",
    everyMs: WALLET_POLL_MS,
    offSwitch: "WALLET_POLLER",
    what: "wallet checks will not run",
  });
}
