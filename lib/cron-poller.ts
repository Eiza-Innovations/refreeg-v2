import type { CronPollerOptions } from "@/types/cron-types";

/**
 * Has the server call one of its own cron routes on a timer, so the job runs on
 * a plain `start` deploy. Set the job's `offSwitch` variable to "off" when
 * something else (such as EventBridge) already calls the route.
 */
export function startCronPoller({
  name,
  path,
  everyMs,
  offSwitch,
  what,
}: CronPollerOptions) {
  const scope = globalThis as unknown as Record<string, unknown>;
  const scopeKey = `__refreegCronPoller:${name}`;
  if (scope[scopeKey] || process.env[offSwitch] === "off") return;

  const secret = process.env.CRON_SECRET;
  if (process.env.NODE_ENV === "production" && !secret) {
    console.warn(`[${name}] CRON_SECRET is not set, so ${what} automatically`);
    return;
  }

  const url = `http://127.0.0.1:${process.env.PORT ?? 3000}${path}`;
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: secret ? { authorization: `Bearer ${secret}` } : {},
      });
      if (!response.ok) {
        console.error(`[${name}] Poll failed with ${response.status}`);
      }
    } catch (error) {
      console.error(`[${name}] Poll failed:`, error);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(tick, everyMs);
  timer.unref();
  scope[scopeKey] = timer;
}
