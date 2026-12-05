"use server";

import { runReport } from "@/lib/campaign-analytics/run-report";
import { unstable_cache } from "next/cache";
import { getFraudRiskData } from "@/actions/admin/campaign-risk-actions";
import { prisma } from "@/lib/prisma";
import { worstSteps } from "@/lib/campaign-analytics/funnel";
import { DAY_MS, reportingWindow } from "@/lib/campaign-analytics/period";
import {
  forecastFor,
  FORECAST_DAYS,
  liveDaysIn,
} from "@/lib/campaign-analytics/velocity";
import {
  BIG_GIFT_AMOUNT,
  RISK_HIGH,
} from "@/lib/campaign-analytics/risk-levels";
import {
  CAMPAIGN_ANALYTICS_TAG,
  ownerName,
  ownerSelect,
} from "@/lib/campaign-analytics/shared";
import { funnelStepOptions } from "@/lib/options/campaign-analytics.options";
import type {
  AnalyticsPeriod,
  CampaignOverview,
  DropOffReport,
  FunnelStep,
  SegmentRow,
  VelocityRow,
} from "@/types/campaign-analytics-types";

const CURVE_DAYS = 30;
const SPARK_DAYS = 14;
const ENDED_LOOKBACK_DAYS = 90;
const funnelSteps = funnelStepOptions.map((option) => option.value);

const median = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
};

type Gift = { causeId: string; amount: number; createdAt: Date };

async function completedGifts(
  causeIds: string[],
  from: Date,
  to: Date,
): Promise<Gift[]> {
  if (causeIds.length === 0) return [];
  const [fiat, crypto] = await Promise.all([
    prisma.donation.findMany({
      where: {
        causeId: { in: causeIds },
        status: "completed",
        createdAt: { gte: from, lt: to },
      },
      select: { causeId: true, amount: true, createdAt: true },
    }),
    prisma.crypto_donations.findMany({
      where: {
        cause_id: { in: causeIds },
        status: "completed",
        created_at: { gte: from, lt: to },
      },
      select: { cause_id: true, amount_in_naira: true, created_at: true },
    }),
  ]);
  const rows: Gift[] = [];
  for (const d of fiat) {
    if (d.createdAt) {
      rows.push({
        causeId: d.causeId,
        amount: Number(d.amount),
        createdAt: d.createdAt,
      });
    }
  }
  for (const d of crypto) {
    if (d.created_at) {
      rows.push({
        causeId: d.cause_id,
        amount: Number(d.amount_in_naira),
        createdAt: d.created_at,
      });
    }
  }
  return rows;
}

async function loadOverview(
  period: AnalyticsPeriod,
): Promise<Omit<CampaignOverview, "highRiskCount">> {
  const w = reportingWindow(period);
  const now = Date.now();
  const yearBefore = new Date(w.from.getTime() - 365 * DAY_MS);
  const earliest = new Date(
    Math.min(yearBefore.getTime(), w.previousFrom.getTime()),
  );

  const causes = await prisma.cause.findMany({
    where: { status: "approved", goal: { gt: 0 } },
    select: {
      id: true,
      goal: true,
      createdAt: true,
      start_date: true,
      end_date: true,
    },
  });
  const causeIds = causes.map((c) => c.id);
  const gifts = await completedGifts(causeIds, earliest, w.to);

  const giftsByCause = new Map<string, Gift[]>();
  for (const g of gifts) {
    const list = giftsByCause.get(g.causeId) ?? [];
    list.push(g);
    giftsByCause.set(g.causeId, list);
  }

  let curEnded = 0;
  let curHit = 0;
  let prevEnded = 0;
  let prevHit = 0;
  const curVelocities: number[] = [];
  const prevVelocities: number[] = [];
  const daysCur: number[] = [];
  const daysPrev: number[] = [];
  const curveBuckets = Array.from({ length: CURVE_DAYS }, () => ({
    cohortSum: 0,
    cohortN: 0,
    avgSum: 0,
    avgN: 0,
  }));

  for (const c of causes) {
    const goal = Number(c.goal);
    const launchedAt = c.start_date ?? c.createdAt;
    if (!launchedAt || launchedAt < yearBefore || launchedAt >= w.to) continue;

    const cGifts = (giftsByCause.get(c.id) ?? [])
      .filter((g) => g.createdAt.getTime() >= launchedAt.getTime())
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    if (c.end_date) {
      const endMs = c.end_date.getTime();
      const raisedAsOfEnd = cGifts
        .filter((g) => g.createdAt.getTime() <= endMs)
        .reduce((sum, g) => sum + g.amount, 0);
      const hit = raisedAsOfEnd >= goal;
      if (c.end_date >= w.from && c.end_date < w.to) {
        curEnded++;
        if (hit) curHit++;
      } else if (c.end_date >= w.previousFrom && c.end_date < w.previousTo) {
        prevEnded++;
        if (hit) prevHit++;
      }
    }

    const curLive = liveDaysIn(launchedAt, c.end_date, w.from, w.to);
    const curSum = cGifts
      .filter((g) => g.createdAt >= w.from && g.createdAt < w.to)
      .reduce((sum, g) => sum + g.amount, 0);
    if (curLive > 0 && curSum > 0) curVelocities.push(curSum / curLive);
    const prevLive = liveDaysIn(
      launchedAt,
      c.end_date,
      w.previousFrom,
      w.previousTo,
    );
    const prevSum = cGifts
      .filter(
        (g) => g.createdAt >= w.previousFrom && g.createdAt < w.previousTo,
      )
      .reduce((sum, g) => sum + g.amount, 0);
    if (prevLive > 0 && prevSum > 0) prevVelocities.push(prevSum / prevLive);

    let cum = 0;
    let reachedAt: Date | null = null;
    const daily = new Map<number, number>();
    for (const g of cGifts) {
      cum += g.amount;
      if (!reachedAt && cum >= goal) reachedAt = g.createdAt;
      const day = Math.floor(
        (g.createdAt.getTime() - launchedAt.getTime()) / DAY_MS,
      );
      if (day >= 0 && day < CURVE_DAYS) {
        daily.set(day, (daily.get(day) ?? 0) + g.amount);
      }
    }
    if (reachedAt) {
      const days = (reachedAt.getTime() - launchedAt.getTime()) / DAY_MS;
      if (reachedAt >= w.from && reachedAt < w.to) daysCur.push(days);
      else if (reachedAt >= w.previousFrom && reachedAt < w.previousTo) {
        daysPrev.push(days);
      }
    }

    const inCohort = launchedAt >= w.from;
    let running = 0;
    for (let day = 0; day < CURVE_DAYS; day++) {
      if (launchedAt.getTime() + day * DAY_MS > now) break;
      running += daily.get(day) ?? 0;
      const pct = 100 * Math.min(running / goal, 1.5);
      const bucket = curveBuckets[day];
      if (inCohort) {
        bucket.cohortSum += pct;
        bucket.cohortN++;
      } else {
        bucket.avgSum += pct;
        bucket.avgN++;
      }
    }
  }

  return {
    successRate: {
      value: curEnded > 0 ? (100 * curHit) / curEnded : null,
      previous: prevEnded > 0 ? (100 * prevHit) / prevEnded : null,
    },
    velocityPerDay: {
      value: median(curVelocities),
      previous: median(prevVelocities),
    },
    daysToGoal: {
      value: median(daysCur),
      previous: median(daysPrev),
    },
    curve: curveBuckets
      .map((b, day) => ({
        day: day + 1,
        cohort: b.cohortN > 0 ? b.cohortSum / b.cohortN : null,
        average: b.avgN > 0 ? b.avgSum / b.avgN : null,
      }))
      .filter((p) => p.cohort !== null || p.average !== null),
    cohortLabel: w.label,
  };
}

const getCampaignOverviewData = unstable_cache(
  loadOverview,
  ["campaign-analytics-overview"],
  { revalidate: 300, tags: [CAMPAIGN_ANALYTICS_TAG] },
);

async function loadVelocity(period: AnalyticsPeriod): Promise<VelocityRow[]> {
  const w = reportingWindow(period);
  const now = Date.now();
  const sparkFrom = new Date(now - SPARK_DAYS * DAY_MS);
  const earliest = new Date(
    Math.min(w.previousFrom.getTime(), sparkFrom.getTime()),
  );

  const causes = await prisma.cause.findMany({
    where: {
      status: "approved",
      goal: { gt: 0 },
      OR: [
        { end_date: null },
        { end_date: { gte: new Date(now - ENDED_LOOKBACK_DAYS * DAY_MS) } },
      ],
    },
    select: {
      id: true,
      title: true,
      category: true,
      goal: true,
      raised: true,
      end_date: true,
      compliance_paused: true,
      start_date: true,
      createdAt: true,
      user: { select: ownerSelect },
    },
  });
  const causeIds = causes.map((c) => c.id);
  const gifts = await completedGifts(causeIds, earliest, w.to);

  const sumsById = new Map<string, { current: number; previous: number }>();
  const dailyById = new Map<string, number[]>();
  for (const g of gifts) {
    const sum = sumsById.get(g.causeId) ?? { current: 0, previous: 0 };
    if (g.createdAt >= w.from && g.createdAt < w.to) sum.current += g.amount;
    else if (g.createdAt >= w.previousFrom && g.createdAt < w.previousTo) {
      sum.previous += g.amount;
    }
    sumsById.set(g.causeId, sum);

    if (g.createdAt >= sparkFrom) {
      const series = dailyById.get(g.causeId) ?? Array(SPARK_DAYS).fill(0);
      const ago = Math.floor((now - g.createdAt.getTime()) / DAY_MS);
      const index = SPARK_DAYS - 1 - ago;
      if (index >= 0 && index < SPARK_DAYS) series[index] += g.amount;
      dailyById.set(g.causeId, series);
    }
  }

  return causes
    .map((cause) => {
      const goal = Number(cause.goal);
      const raised = Number(cause.raised ?? 0);
      const launchedAt = cause.start_date ?? cause.createdAt;
      const sum = sumsById.get(cause.id);
      const curLive = launchedAt
        ? liveDaysIn(launchedAt, cause.end_date, w.from, w.to)
        : w.days;
      const prevLive = launchedAt
        ? liveDaysIn(launchedAt, cause.end_date, w.previousFrom, w.previousTo)
        : w.days;
      const perDay = curLive > 0 ? (sum?.current ?? 0) / curLive : 0;
      const previousPerDay = prevLive > 0 ? (sum?.previous ?? 0) / prevLive : 0;
      const series = dailyById.get(cause.id) ?? Array(SPARK_DAYS).fill(0);
      const endsAt = cause.end_date?.getTime() ?? null;
      const ended = endsAt != null && endsAt < now;
      const daysLeft =
        endsAt == null ? null : Math.max(0, Math.ceil((endsAt - now) / DAY_MS));
      const trailingTotal = series.reduce((total, value) => total + value, 0);
      const ageDays = launchedAt
        ? Math.min(
            FORECAST_DAYS,
            Math.max(1, Math.ceil((now - launchedAt.getTime()) / DAY_MS)),
          )
        : FORECAST_DAYS;
      const trailingDaily = trailingTotal / ageDays;
      return {
        id: cause.id,
        title: cause.title,
        owner: ownerName(cause.user),
        category: cause.category,
        state: cause.compliance_paused
          ? ("frozen" as const)
          : ended
            ? ("ended" as const)
            : ("live" as const),
        raised,
        goal,
        perDay,
        previousPerDay,
        daily: series,
        daysLeft,
        ...forecastFor({
          raised,
          goal,
          daysLeft,
          trailingDaily,
          ageDays,
        }),
      };
    })
    .sort((a, b) => b.perDay - a.perDay);
}

const getVelocityData = unstable_cache(
  loadVelocity,
  ["campaign-analytics-velocity"],
  { revalidate: 300, tags: [CAMPAIGN_ANALYTICS_TAG] },
);

async function loadDropOff(period: AnalyticsPeriod): Promise<DropOffReport> {
  const w = reportingWindow(period);

  const [currentSteps, prevSteps, events] = await Promise.all([
    prisma.campaign_funnel_events.groupBy({
      by: ["step"],
      where: { created_at: { gte: w.from, lt: w.to } },
      _count: { _all: true },
    }),
    prisma.campaign_funnel_events.groupBy({
      by: ["step"],
      where: { created_at: { gte: w.previousFrom, lt: w.previousTo } },
      _count: { _all: true },
    }),
    prisma.campaign_funnel_events.findMany({
      where: { created_at: { gte: w.from, lt: w.to } },
      orderBy: { created_at: "asc" },
      select: {
        cause_id: true,
        session_id: true,
        step: true,
        reason: true,
        device: true,
        amount: true,
        first_time: true,
      },
    }),
  ]);

  const causeIds = Array.from(new Set(events.map((e) => e.cause_id)));
  const causesWithImage = new Set(
    causeIds.length > 0
      ? (
          await prisma.cause.findMany({
            where: { id: { in: causeIds }, image: { not: null } },
            select: { id: true },
          })
        ).map((c) => c.id)
      : [],
  );

  const curMap = new Map(currentSteps.map((r) => [r.step, r._count._all]));
  const prevMap = new Map(prevSteps.map((r) => [r.step, r._count._all]));

  const paidSessions = new Set(
    events
      .filter((e) => e.step === "paid")
      .map((e) => `${e.session_id}:${e.cause_id}`),
  );

  const firstFailureReason = new Map<string, string>();
  const bySessionCause = new Map<
    string,
    {
      device: string | null;
      big_gift: boolean;
      first_time: boolean;
      no_photo: boolean;
      steps: Set<FunnelStep>;
    }
  >();

  for (const e of events) {
    const key = `${e.session_id}:${e.cause_id}`;
    if (
      e.step === "failed" &&
      e.reason &&
      !paidSessions.has(key) &&
      !firstFailureReason.has(key)
    ) {
      firstFailureReason.set(key, e.reason);
    }
    const entry = bySessionCause.get(key) ?? {
      device: e.device,
      big_gift: false,
      first_time: false,
      no_photo: !causesWithImage.has(e.cause_id),
      steps: new Set<FunnelStep>(),
    };
    if (e.device && !entry.device) entry.device = e.device;
    if (e.amount != null && Number(e.amount) > BIG_GIFT_AMOUNT) {
      entry.big_gift = true;
    }
    if (e.first_time) entry.first_time = true;
    if (funnelSteps.includes(e.step as FunnelStep)) {
      entry.steps.add(e.step as FunnelStep);
    }
    bySessionCause.set(key, entry);
  }

  const reasonCounts = new Map<string, number>();
  for (const reason of firstFailureReason.values()) {
    reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
  }

  const segmentRows: SegmentRow[] = [...bySessionCause.values()].map((s) => ({
    device: s.device,
    big_gift: s.big_gift,
    first_time: s.first_time,
    no_photo: s.no_photo,
    view: s.steps.has("view") ? 1 : 0,
    give: s.steps.has("give") ? 1 : 0,
    amount: s.steps.has("amount") ? 1 : 0,
    payment: s.steps.has("payment") ? 1 : 0,
    paid: s.steps.has("paid") ? 1 : 0,
  }));

  return {
    steps: funnelSteps.map((step) => ({
      step,
      sessions: curMap.get(step) ?? 0,
      previous: prevMap.get(step) ?? 0,
    })),
    reasons: [...reasonCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([reason, sessions]) => ({ reason, sessions })),
    segments: worstSteps(segmentRows),
  };
}

const getDropOffData = unstable_cache(
  loadDropOff,
  ["campaign-analytics-drop-off"],
  { revalidate: 300, tags: [CAMPAIGN_ANALYTICS_TAG] },
);

export async function getCampaignOverview(period: AnalyticsPeriod) {
  return runReport("Campaign analytics", period, async () => {
    const [overview, risk] = await Promise.all([
      getCampaignOverviewData(period),
      getFraudRiskData(),
    ]);
    return {
      ...overview,
      highRiskCount: risk.rows.filter((row) => row.score >= RISK_HIGH).length,
    };
  });
}

export async function getFundingVelocity(period: AnalyticsPeriod) {
  return runReport("Campaign analytics", period, () => getVelocityData(period));
}

export async function getCampaignDropOff(period: AnalyticsPeriod) {
  return runReport("Campaign analytics", period, () => getDropOffData(period));
}

export async function getFraudRisk() {
  return runReport("Campaign analytics", null, () => getFraudRiskData());
}
