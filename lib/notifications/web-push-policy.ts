import { LAGOS_OFFSET_MS } from "@/lib/campaign-analytics/period";
import type { WebPushPreferences } from "@/types/web-push-types";

export const defaultWebPushPreferences: WebPushPreferences = {
  new_campaigns: true,
  campaign_funding: true,
  wishlist_activity: true,
  campaign_updates: true,
  product_news: true,
  quiet_hours: true,
};

export const PUSH_ATTEMPT_LIMIT = 5;
export const PUSH_EXPIRY_MS = 24 * 60 * 60 * 1000;
/** Invalid configuration uses the safe default rather than deleting early. */
export function pushRetentionMs(
  days = process.env.PUSH_DELIVERY_RETENTION_DAYS,
) {
  const parsed = Number(days);
  const retention =
    Number.isInteger(parsed) && parsed >= 1 && parsed <= 365 ? parsed : 30;
  return retention * 24 * 60 * 60 * 1000;
}

export function quietHoursEnd(now: Date): Date | null {
  const local = new Date(now.getTime() + LAGOS_OFFSET_MS);
  const hour = local.getUTCHours();
  if (hour >= 7 && hour < 22) return null;
  local.setUTCDate(local.getUTCDate() + (hour >= 22 ? 1 : 0));
  local.setUTCHours(7, 0, 0, 0);
  return new Date(local.getTime() - LAGOS_OFFSET_MS);
}

export function retryAt(now: Date, attempts: number): Date {
  return new Date(now.getTime() + 30_000 * 2 ** Math.min(attempts, 10));
}

export function reachedThresholds(raised: number, goal: number) {
  return goal > 0
    ? [25, 50, 75, 100].filter((n) => raised * 100 >= goal * n)
    : [];
}
