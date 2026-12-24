import { processWebEvents } from "./web-push-fanout";
import {
  cleanupWebPushDeliveries,
  deliverPendingWebPushes,
} from "./web-push-delivery";
import { processFollowerMilestoneEmails } from "@/lib/donations/follower-milestones";

function schedule(name: string, every: number, work: () => Promise<unknown>) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await work();
    } catch {
      console.error(`[web-push] ${name} poll failed`);
    } finally {
      running = false;
    }
  }, every);
  timer.unref();
  return timer;
}

export function startWebPushPoller() {
  const scope = globalThis as unknown as Record<string, unknown>;
  // Follower email is not dependent on VAPID or the web-push toggle.
  if (!scope.__refreegFollowerMilestonePoller)
    scope.__refreegFollowerMilestonePoller = schedule(
      "follower email",
      10_000,
      processFollowerMilestoneEmails,
    );
  if (scope.__refreegWebPushPoller || process.env.WEB_PUSH_POLLER === "off")
    return;
  scope.__refreegWebPushPoller = [
    schedule("fan-out", 10_000, processWebEvents),
    schedule("delivery", 5_000, deliverPendingWebPushes),
    schedule("cleanup", 60_000, cleanupWebPushDeliveries),
  ];
}
