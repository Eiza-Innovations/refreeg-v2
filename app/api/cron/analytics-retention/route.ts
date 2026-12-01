import { NextRequest, NextResponse } from "next/server";
import { assertCronAuthorized } from "@/lib/api/cron-auth";
import { rollupDailyPlatformMetrics } from "@/lib/analytics/daily-metrics-rollup";
import { anonymizeExpiredAnalyticsEvents } from "@/lib/analytics/anonymize-expired-events";

export const dynamic = "force-dynamic";

/**
 * Daily analytics maintenance job (Ticket 15). Schedule once per day shortly
 * after UTC midnight, e.g. via Vercel Cron:
 *   { "path": "/api/cron/analytics-retention", "schedule": "17 0 * * *" }
 *
 * It does two things, in order:
 *   1. Roll up yesterday's platform KPIs into daily_platform_metrics (idempotent
 *      upsert by date, so re-runs/backfills are safe).
 *   2. Null the personal link fields (session_id / user_id / reference on funnel
 *      events; user_id on cause_shares) on rows older than the retention window
 *      (ANALYTICS_EVENT_RETENTION_MONTHS, proposed 12 months).
 *
 * Both jobs touch only aggregate / behavioural rows; no personal fields are
 * written, and the rollup table itself contains no personal data.
 */
export async function POST(req: NextRequest) {
  const denied = assertCronAuthorized(req);
  if (denied) return denied;

  // Optional backfill: ?from=YYYY-MM-DD&to=YYYY-MM-DD re-rolls a range.
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");

  let rollup;
  if (from && to) {
    const fromDay = new Date(`${from}T00:00:00Z`);
    const toDay = new Date(`${to}T00:00:00Z`);
    if (Number.isNaN(fromDay.getTime()) || Number.isNaN(toDay.getTime())) {
      return NextResponse.json(
        { success: false, error: "Invalid from/to date (use YYYY-MM-DD)." },
        { status: 400 },
      );
    }
    const { rollupDailyPlatformMetricsRange } =
      await import("@/lib/analytics/daily-metrics-rollup");
    const rows = await rollupDailyPlatformMetricsRange(fromDay, toDay);
    rollup = { range: { from, to }, days: rows.length };
  } else {
    const result = await rollupDailyPlatformMetrics();
    rollup = { date: result.date.toISOString().slice(0, 10) };
  }

  const anonymized = await anonymizeExpiredAnalyticsEvents();

  return NextResponse.json({
    success: true,
    rollup,
    anonymized: {
      cutoff: anonymized.cutoff.toISOString(),
      funnelRows: anonymized.funnelRows,
      shareRows: anonymized.shareRows,
    },
  });
}
