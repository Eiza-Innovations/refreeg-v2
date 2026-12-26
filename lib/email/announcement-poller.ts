import { startCronPoller } from "@/lib/cron-poller";

export const POLL_MS = 60_000;

/**
 * Sends due announcements once a minute. Safe on several instances: the sender
 * claims each announcement with a conditional update, so only one sends it.
 */
export function startAnnouncementPoller() {
  startCronPoller({
    name: "announcements",
    path: "/api/cron/send-announcements",
    everyMs: POLL_MS,
    offSwitch: "ANNOUNCEMENT_POLLER",
    what: "scheduled announcements will not send",
  });
}
