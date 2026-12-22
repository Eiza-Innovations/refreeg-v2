import { processWebEvents } from "./web-push-fanout";
import {
  cleanupWebPushDeliveries,
  deliverPendingWebPushes,
} from "./web-push-delivery";

export function startWebPushPoller() {
  const scope = globalThis as unknown as Record<string, unknown>;
  if (scope.__refreegWebPushPoller || process.env.WEB_PUSH_POLLER === "off")
    return;
  let running = false;
  let cleanupAt = 0;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await processWebEvents();
      await deliverPendingWebPushes();
      if (Date.now() >= cleanupAt) {
        await cleanupWebPushDeliveries();
        cleanupAt = Date.now() + 60_000;
      }
    } catch {
      console.error("[web-push] Poll failed");
    } finally {
      running = false;
    }
  }, 10_000);
  timer.unref();
  scope.__refreegWebPushPoller = timer;
}
