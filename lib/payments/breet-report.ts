import "server-only";
import { prisma } from "@/lib/prisma";
import { breetEnvironment } from "@/lib/payments/breet-processing";
import { settlementStatus } from "@/lib/payments/breet-report-status";
import { requireAdmin } from "@/lib/auth/admin-auth";
import { auth } from "@/lib/auth/auth";

const PAGE_SIZE = 50;
const STALE_MS = 30 * 60_000;

async function readRows(beneficiaryId?: string, page = 1) {
  const environment = breetEnvironment();
  // Scope organizers to the original verified beneficiary, not the current campaign owner.
  const intents = beneficiaryId
    ? await prisma.cryptoPaymentIntent.findMany({
        where: { environment, beneficiaryId },
        select: { id: true },
      })
    : null;
  const where = {
    environment,
    ...(intents ? { intentId: { in: intents.map((i) => i.id) } } : {}),
  };
  const [deposits, count] = await Promise.all([
    prisma.breetDeposit.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { tradeId: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.breetDeposit.count({ where }),
  ]);
  const donations = await prisma.crypto_donations.findMany({
    where: {
      id: {
        in: deposits.flatMap((deposit) =>
          deposit.donationId ? [deposit.donationId] : [],
        ),
      },
    },
    select: { id: true, amount_in_naira: true },
  });
  const payouts = await prisma.breetSettlement.findMany({
    where: { environment, tradeId: { in: deposits.map((d) => d.tradeId) } },
    select: {
      tradeId: true,
      status: true,
      payoutAmount: true,
      fee: true,
      currency: true,
    },
  });
  const linked = await prisma.cryptoPaymentIntent.findMany({
    where: {
      environment,
      id: { in: deposits.flatMap((d) => (d.intentId ? [d.intentId] : [])) },
      ...(beneficiaryId ? { beneficiaryId } : {}),
    },
    select: { id: true, causeId: true },
  });
  const causes = await prisma.cause.findMany({
    where: { id: { in: linked.map((i) => i.causeId) } },
    select: { id: true, title: true },
  });
  return {
    environment,
    count,
    page,
    pageSize: PAGE_SIZE,
    rows: deposits.map((d) => {
      const attempts = payouts.filter((p) => p.tradeId === d.tradeId);
      const status = settlementStatus(d, attempts);
      const payout =
        status === "settled"
          ? attempts.find(
              (p) => p.status === "completed" && p.currency === "NGN",
            )
          : undefined;
      const intent = linked.find((i) => i.id === d.intentId);
      return {
        reference: d.tradeId,
        campaign:
          causes.find((c) => c.id === intent?.causeId)?.title ??
          "Unlinked / historical",
        received: d.cryptoAmount.toString(),
        donationValue:
          donations
            .find((record) => record.id === d.donationId)
            ?.amount_in_naira?.toString() ?? null,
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
    prisma.breetReconcileRun.findFirst({
      where: { environment },
      orderBy: { startedAt: "desc" },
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
