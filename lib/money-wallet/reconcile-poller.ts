export const WALLET_POLL_MS = 15 * 60_000;

const POLLER_KEY = "__refreegWalletPoller";

/**
 * Runs the wallet checks without an outside scheduler, like the announcement
 * poller. Safe on several instances: every change it makes is conditional. Set
 * WALLET_POLLER=off when something else calls /api/cron/wallet-reconcile.
 */
export function startWalletPoller() {
  const scope = globalThis as unknown as Record<string, unknown>;
  if (scope[POLLER_KEY] || process.env.WALLET_POLLER === "off") return;
  if (process.env.NEXT_PUBLIC_MONEY_WALLET_ENABLED !== "true") return;

  const secret = process.env.CRON_SECRET;
  if (process.env.NODE_ENV === "production" && !secret) {
    console.warn(
      "[wallet] CRON_SECRET is not set, so wallet checks will not run",
    );
    return;
  }

  const url = `http://127.0.0.1:${process.env.PORT ?? 3000}/api/cron/wallet-reconcile`;
  const tick = async () => {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: secret ? { authorization: `Bearer ${secret}` } : {},
      });
      if (!response.ok) {
        console.error(`[wallet] Checks failed with ${response.status}`);
      }
    } catch (error) {
      console.error("[wallet] Checks failed:", error);
    }
  };

  const timer = setInterval(tick, WALLET_POLL_MS);
  timer.unref();
  scope[POLLER_KEY] = timer;
}
