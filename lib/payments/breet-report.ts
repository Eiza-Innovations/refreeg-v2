import "server-only";
import { prisma } from "@/lib/prisma";
import { breetEnvironment } from "@/lib/payments/breet-verification";
import { settlementStatus } from "@/lib/payments/breet-report-status";
import { requireAdmin } from "@/lib/auth/admin-auth";
import { auth } from "@/lib/auth/auth";

const PAGE_SIZE = 50;
const STALE_MS = 30 * 60_000;

async function readRows(beneficiaryId?: string, page = 1) {
  const environment = breetEnvironment();
  const where = {
    environment,
    ...(beneficiaryId ? { intent: { environment, beneficiaryId } } : {}),
  };
  const [deposits, count] = await Promise.all([
    prisma.breetDeposit.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { tradeId: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        tradeId: true,
        donationId: true,
        status: true,
        cryptoAmount: true,
        amountUsd: true,
        rate: true,
        feeUsd: true,
        flagFeeUsd: true,
        markupPercent: true,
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
      select: { id: true, amount_in_naira: true },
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
  const donationsById = new Map(
    donations.map((row) => [row.id, row.amount_in_naira]),
  );
  const causesById = new Map(causes.map((row) => [row.id, row.title]));
  const payoutsByTrade = new Map<string, typeof payouts>();
  for (const payout of payouts) {
    const attempts = payoutsByTrade.get(payout.tradeId);
    if (attempts) attempts.push(payout);
    else payoutsByTrade.set(payout.tradeId, [payout]);
  }
  return {
    environment,
    count,
    page,
    pageSize: PAGE_SIZE,
    rows: deposits.map((d) => {
      const attempts = payoutsByTrade.get(d.tradeId) ?? [];
      const status = settlementStatus(d, attempts);
      const payout =
        status === "settled"
          ? attempts.find(
              (p) => p.status === "completed" && p.currency === "NGN",
            )
          : undefined;
      const campaign =
        d.intent?.environment === environment
          ? causesById.get(d.intent.causeId)
          : undefined;
      return {
        reference: d.tradeId,
        campaign: campaign ?? "Unlinked / historical",
        received: d.cryptoAmount.toString(),
        donationValue: d.donationId
          ? (donationsById.get(d.donationId)?.toString() ?? null)
          : null,
        gross: d.amountUsd.mul(d.rate).toFixed(2),
        feeUsd: d.feeUsd?.toString() ?? null,
        flagFeeUsd: d.flagFeeUsd?.toString() ?? null,
        markupPercent: d.markupPercent?.toString() ?? null,
        payout: payout?.payoutAmount?.toString() ?? null,
        payoutFee: payout?.fee?.toString() ?? null,
        depositStatus: d.status,
        settlementStatus: status,
        updatedAt: d.updatedAt.toISOString(),
      };
    }),
  };
}

export async function organizerBreetReport(page: number) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Authentication required");
  const report = await readRows(session.user.id, page);
  return {
    ...report,
    rows: report.rows.map(
      ({ feeUsd, flagFeeUsd, markupPercent, payoutFee, gross, ...row }) => row,
    ),
  };
}

export async function breetHealth() {
  const environment = breetEnvironment();
  const now = new Date();
  const cutoff = new Date(now.getTime() - STALE_MS);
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
  const unhealthy =
    stale || heartbeat?.status !== "success" || overdueEvents > 0;
  return {
    environment,
    stale,
    unhealthy,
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

export async function adminBreetReport(page: number) {
  await requireAdmin();
  const environment = breetEnvironment();
  const [report, health, withdrawalsNeedingReview] = await Promise.all([
    readRows(undefined, page),
    breetHealth(),
    prisma.breetSettlement.count({
      where: { environment, status: { in: ["rejected", "reversed"] } },
    }),
  ]);
  return { ...report, health, withdrawalsNeedingReview };
}

export function reportPage(value: string | undefined) {
  return Math.min(1000, Math.max(1, Number.parseInt(value || "1", 10) || 1));
}
