import { prisma } from "@/lib/prisma";
import { DATA_RETENTION_POLICY } from "@/lib/config/retention";

export interface AnonymizedEventCounts {
  cutoff: Date;
  funnelRows: number;
  shareRows: number;
}

/**
 * Drops the personal link fields from analytics event rows once they fall
 * outside the agreed retention window (Ticket 15).
 *
 * After `ANALYTICS_EVENT_RETENTION_MONTHS` (proposed 12 months) the following
 * are set to NULL so the rows can no longer be tied back to a person or
 * session, while the aggregate counts they feed stay intact:
 *  - campaign_funnel_events.session_id, .user_id, .reference
 *  - cause_shares.user_id
 *
 * The rows themselves are KEPT — only the identifiers are stripped. This keeps
 * historical drop-off and share funnels stable while limiting how long a
 * session/user can be re-identified from behavioural data.
 *
 * Idempotent: re-running only re-nulls rows that are already null. Schedule it
 * daily (e.g. via the existing cron/Vercel route) after the daily rollup.
 */
export async function anonymizeExpiredAnalyticsEvents(
  now: Date = new Date(),
): Promise<AnonymizedEventCounts> {
  const cutoff = subtractMonths(
    now,
    DATA_RETENTION_POLICY.ANALYTICS_EVENT_RETENTION_MONTHS,
  );

  const [funnel, shares] = await Promise.all([
    prisma.campaign_funnel_events.updateMany({
      where: {
        created_at: { lt: cutoff },
        OR: [
          { session_id: { not: null } },
          { user_id: { not: null } },
          { reference: { not: null } },
        ],
      },
      data: {
        session_id: null,
        user_id: null,
        reference: null,
      },
    }),
    prisma.cause_shares.updateMany({
      where: {
        created_at: { lt: cutoff },
        user_id: { not: null },
      },
      data: {
        user_id: null,
      },
    }),
  ]);

  return {
    cutoff,
    funnelRows: funnel.count,
    shareRows: shares.count,
  };
}

/** Subtract a number of calendar months from `from`, clamping the day. */
function subtractMonths(from: Date, months: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - months);
  // Clamp to the last day of the target month (e.g. Mar 31 - 1 month -> Feb 28/29).
  const lastDay = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}
