"use server";

import { auth } from "@/lib/auth/auth";
import { getUserRole } from "@/lib/auth/admin-auth";
import {
  getDailyMetricsRange,
  getMetricsSummary,
} from "@/lib/analytics/daily-metrics-read";

/**
 * Rollup-backed platform KPIs (Ticket 15).
 *
 * These read the personal-data-free `daily_platform_metrics` table instead of
 * scanning live transactional tables, so the trend cards stay fast and stable
 * after source rows are anonymized or soft-deleted. Migrate the existing
 * trend dashboards (donations / signatures / shares / follows / comments /
 * saves / funnel-over-time) onto these; category-breakdown cards stay on live
 * tables (they are not in the rollup by design).
 *
 * Manager+ only, mirroring the admin overview guard.
 */

async function requireManager() {
  const session = await auth();
  const userId = session?.user?.id;
  const role = userId ? await getUserRole(userId) : "user";
  if (role !== "admin" && role !== "manager") {
    return { ok: false as const, error: "Unauthorized" };
  }
  return { ok: true as const };
}

/** Top-line totals for the last `windowDays` days (default 30). */
export async function getPlatformKpiSummary(windowDays = 30) {
  const guard = await requireManager();
  if (!guard.ok)
    return { success: false as const, error: guard.error, data: null };
  const data = await getMetricsSummary(windowDays);
  return { success: true as const, data };
}

/** Daily series for the last `windowDays` days, for trend charts. */
export async function getPlatformKpiSeries(windowDays = 30) {
  const guard = await requireManager();
  if (!guard.ok)
    return { success: false as const, error: guard.error, data: null };
  const to = new Date();
  const from = new Date(to.getTime() - (windowDays - 1) * 24 * 60 * 60 * 1000);
  const rows = await getDailyMetricsRange(from, to);
  const data = rows.map((r) => ({
    date: r.date.toISOString().slice(0, 10),
    donation_count: r.donation_count,
    donation_amount: Number(r.donation_amount),
    gift_count: r.gift_count,
    gift_amount: Number(r.gift_amount),
    signatures: r.signatures,
    shares: r.shares,
    follows: r.follows,
    comments: r.comments,
    saves: r.saves,
    funnel_steps: r.funnel_steps as Record<string, number>,
  }));
  return { success: true as const, data };
}
