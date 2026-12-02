import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { breetEnvironment } from "@/lib/payments/breet-verification";
import { settlementStatus } from "@/lib/payments/breet-report-status";
import { requireAdmin } from "@/lib/auth/admin-auth";
import type {
  BreetAdminReport,
  BreetAdminRow,
  BreetAdminSummary,
  BreetHealth,
} from "@/types/breet-report-types";

export const REPORT_PAGE_SIZE = 50;
const STALE_MS = 30 * 60_000;

export const round2 = (value: number) => Math.round(value * 100) / 100;
export const toNumber = (value: Prisma.Decimal | null | undefined) =>
  value == null ? null : value.toNumber();

export function completedPayout<T extends { status: string; currency: string }>(
  attempts: T[],
) {
  return attempts.find((p) => p.status === "completed" && p.currency === "NGN");
}

export function groupByTrade<T extends { tradeId: string }>(rows: T[]) {
  const byTrade = new Map<string, T[]>();
  for (const row of rows) {
    const attempts = byTrade.get(row.tradeId);
    if (attempts) attempts.push(row);
    else byTrade.set(row.tradeId, [row]);
  }
  return byTrade;
}

async function adminRows(page: number) {
  const environment = breetEnvironment();
  const where = { environment };
  const [deposits, count] = await Promise.all([
    prisma.breetDeposit.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { tradeId: "asc" }],
      skip: (page - 1) * REPORT_PAGE_SIZE,
      take: REPORT_PAGE_SIZE,
      select: {
        tradeId: true,
        donationId: true,
        status: true,
        cryptoAmount: true,
        amountUsd: true,
        rate: true,
        feeUsd: true,
        flagFeeUsd: true,
        settlementFailedAt: true,
        updatedAt: true,
        intent: { select: { causeId: true, environment: true } },
      },
    }),
    prisma.breetDeposit.count({ where }),
  ]);
  const [donations, payouts, causes] = await Promise.all([
    prisma.crypto_donations.findMany({
      where: {
        id: {
          in: deposits.flatMap((d) => (d.donationId ? [d.donationId] : [])),
        },
      },
      select: { id: true, amount_in_naira: true, created_at: true },
    }),
    prisma.breetSettlement.findMany({
      where: { environment, tradeId: { in: deposits.map((d) => d.tradeId) } },
      select: {
        tradeId: true,
        status: true,
        payoutAmount: true,
        fee: true,
        currency: true,
      },
    }),
    prisma.cause.findMany({
      where: {
        id: {
          in: deposits.flatMap((d) =>
            d.intent?.environment === environment ? [d.intent.causeId] : [],
          ),
        },
      },
      select: { id: true, title: true },
    }),
  ]);
  const donationsById = new Map(donations.map((row) => [row.id, row]));
  const titles = new Map(causes.map((row) => [row.id, row.title]));
  const payoutsByTrade = groupByTrade(payouts);

  const rows: BreetAdminRow[] = deposits.map((d) => {
    const attempts = payoutsByTrade.get(d.tradeId) ?? [];
    const status = settlementStatus(d, attempts);
    const paid = status === "settled" ? completedPayout(attempts) : undefined;
    const donation = d.donationId ? donationsById.get(d.donationId) : undefined;
    const rate = d.rate.toNumber();
    const gross = round2(d.amountUsd.toNumber() * rate);
    const credited = donation ? round2(Number(donation.amount_in_naira)) : null;
    const providerUsd =
      d.feeUsd == null && d.flagFeeUsd == null
        ? null
        : (toNumber(d.feeUsd) ?? 0) + (toNumber(d.flagFeeUsd) ?? 0);
    const payout = toNumber(paid?.payoutAmount);
    return {
      reference: d.tradeId,
      campaign:
        (d.intent?.environment === environment
          ? titles.get(d.intent.causeId)
          : undefined) ?? "Unlinked",
      date: (donation?.created_at ?? d.updatedAt).toISOString(),
      depositStatus: d.status,
      settlementStatus: status,
      receivedUsdt: d.cryptoAmount.toString(),
      gross,
      credited,
      charged: credited === null ? null : round2(gross - credited),
      breetFee: providerUsd === null ? null : round2(providerUsd * rate),
      payout,
      payoutFee: toNumber(paid?.fee),
      variance:
        payout !== null && credited !== null ? round2(payout - credited) : null,
    };
  });
  return { environment, count, page, pageSize: REPORT_PAGE_SIZE, rows };
}

export async function breetHealth(): Promise<BreetHealth> {
  const environment = breetEnvironment();
  const cutoff = new Date(Date.now() - STALE_MS);
  const [
    heartbeat,
    overdueEvents,
    pendingEvents,
    flagged,
    failedSignals,
    unlinked,
    staleDeposits,
  ] = await Promise.all([
    prisma.breetReconcileRun.findUnique({
      where: { environment },
      select: { finishedAt: true, status: true, errorCount: true },
    }),
    prisma.breetWebhookEvent.count({
      where: { environment, processedAt: null, receivedAt: { lt: cutoff } },
    }),
    prisma.breetWebhookEvent.count({
      where: { environment, processedAt: null },
    }),
    prisma.breetDeposit.count({ where: { environment, status: "flagged" } }),
    prisma.breetDeposit.count({
      where: { environment, settlementFailedAt: { not: null } },
    }),
    prisma.breetDeposit.count({ where: { environment, intentId: null } }),
    prisma.breetDeposit.count({
      where: { environment, status: "pending", updatedAt: { lt: cutoff } },
    }),
  ]);
  const stale = !heartbeat?.finishedAt || heartbeat.finishedAt < cutoff;
  return {
    environment,
    stale,
    unhealthy: stale || heartbeat?.status !== "success" || overdueEvents > 0,
    overdueEvents,
    pendingEvents,
    flagged,
    failedSignals,
    unlinked,
    staleDeposits,
    lastRun: heartbeat?.finishedAt?.toISOString() ?? null,
    lastRunStatus: heartbeat?.status ?? "never",
    lastRunErrors: heartbeat?.errorCount ?? 0,
  };
}

/** Totals across every completed deposit, not just the visible page. */
async function adminSummary(
  environment: string,
): Promise<BreetAdminSummary | null> {
  try {
    const [[totals], paid] = await Promise.all([
      prisma.$queryRaw<
        {
          received: Prisma.Decimal;
          gross: Prisma.Decimal;
          credited: Prisma.Decimal;
        }[]
      >(Prisma.sql`
        SELECT COALESCE(SUM(d."cryptoAmount"), 0) AS received,
               COALESCE(SUM(d."amountUsd" * d."rate"), 0) AS gross,
               COALESCE(SUM(cd."amount_in_naira"), 0) AS credited
        FROM "breet_deposits" d
        LEFT JOIN "crypto_donations" cd ON cd."id" = d."donationId"
        WHERE d."environment" = ${environment} AND d."status" = 'completed'
      `),
      prisma.breetSettlement.aggregate({
        where: { environment, status: "completed", currency: "NGN" },
        _sum: { payoutAmount: true },
      }),
    ]);
    return {
      receivedUsdt: Number(totals.received),
      gross: round2(Number(totals.gross)),
      credited: round2(Number(totals.credited)),
      paid: round2(Number(paid._sum.payoutAmount ?? 0)),
    };
  } catch (error) {
    console.error("Breet admin summary unavailable:", error);
    return null;
  }
}

export async function adminBreetReport(
  page: number,
): Promise<BreetAdminReport> {
  await requireAdmin();
  const environment = breetEnvironment();
  const [report, health, summary, withdrawalsNeedingReview] = await Promise.all(
    [
      adminRows(page),
      breetHealth(),
      adminSummary(environment),
      prisma.breetSettlement.count({
        where: { environment, status: { in: ["rejected", "reversed"] } },
      }),
    ],
  );
  return { ...report, health, summary, withdrawalsNeedingReview };
}

export function reportPage(value: string | undefined) {
  return Math.min(1000, Math.max(1, Number.parseInt(value || "1", 10) || 1));
}
