import "server-only";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { isUuid } from "@/lib/uuid";
import { breetEnvironment } from "@/lib/payments/breet-verification";
import { settlementStatus } from "@/lib/payments/breet-report-status";
import {
  REPORT_PAGE_SIZE,
  completedPayout,
  groupByTrade,
  round2,
  toNumber,
} from "@/lib/payments/breet-report";
import type {
  BreetOrganizerReport,
  BreetOrganizerRow,
  BreetOrganizerStatus,
  BreetSettlementStatus,
} from "@/types/breet-report-types";

const MAX_DEPOSITS = 1000;

const ownerStatus: Record<BreetSettlementStatus, BreetOrganizerStatus> = {
  settled: "paid",
  processing: "processing",
  unconfirmed: "processing",
  not_ready: "processing",
  failed: "delayed",
  review_required: "delayed",
};

/** A creator's own crypto donations and where each payout stands. */
export async function organizerBreetReport(
  page: number,
  causeParam?: string,
): Promise<BreetOrganizerReport> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) throw new Error("Authentication required");
  const environment = breetEnvironment();
  const causeId = isUuid(causeParam) ? causeParam : undefined;

  const [deposits, cause] = await Promise.all([
    prisma.breetDeposit.findMany({
      where: {
        environment,
        status: "completed",
        donationId: { not: null },
        intent: {
          environment,
          beneficiaryId: userId,
          ...(causeId ? { causeId } : {}),
        },
      },
      orderBy: { updatedAt: "desc" },
      take: MAX_DEPOSITS,
      select: {
        tradeId: true,
        donationId: true,
        status: true,
        settlementFailedAt: true,
        intent: { select: { causeId: true } },
      },
    }),
    causeId
      ? prisma.cause.findFirst({
          where: { id: causeId, userId },
          select: { id: true, title: true },
        })
      : Promise.resolve(null),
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
        currency: true,
      },
    }),
    prisma.cause.findMany({
      where: { userId },
      select: { id: true, title: true },
    }),
  ]);
  const donationsById = new Map(donations.map((row) => [row.id, row]));
  const titles = new Map(causes.map((row) => [row.id, row.title]));
  const payoutsByTrade = groupByTrade(payouts);

  const rows: BreetOrganizerRow[] = deposits
    .flatMap((d) => {
      const donation = d.donationId
        ? donationsById.get(d.donationId)
        : undefined;
      if (!donation || !d.intent) return [];
      const attempts = payoutsByTrade.get(d.tradeId) ?? [];
      const status = settlementStatus(d, attempts);
      return [
        {
          id: d.tradeId,
          date: (donation.created_at ?? new Date(0)).toISOString(),
          campaign: titles.get(d.intent.causeId) ?? "Campaign",
          credited: round2(Number(donation.amount_in_naira)),
          payout:
            status === "settled"
              ? toNumber(completedPayout(attempts)?.payoutAmount)
              : null,
          status: ownerStatus[status],
        },
      ];
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const sum = (
    list: BreetOrganizerRow[],
    pick: (r: BreetOrganizerRow) => number,
  ) => round2(list.reduce((total, row) => total + pick(row), 0));
  const paid = rows.filter((r) => r.status === "paid");
  return {
    count: rows.length,
    page,
    pageSize: REPORT_PAGE_SIZE,
    rows: rows.slice((page - 1) * REPORT_PAGE_SIZE, page * REPORT_PAGE_SIZE),
    summary: {
      raised: sum(rows, (r) => r.credited),
      paid: sum(paid, (r) => r.payout ?? r.credited),
      onTheWay: sum(
        rows.filter((r) => r.status !== "paid"),
        (r) => r.credited,
      ),
    },
    cause,
  };
}

/** Which of a creator's campaigns have received at least one crypto donation. */
export async function causeIdsWithCryptoDonations(userId: string) {
  try {
    const environment = breetEnvironment();
    const grouped = await prisma.cryptoPaymentIntent.groupBy({
      by: ["causeId"],
      where: {
        environment,
        beneficiaryId: userId,
        deposits: { some: { status: "completed", donationId: { not: null } } },
      },
    });
    return new Set(grouped.map((row) => row.causeId));
  } catch (error) {
    console.error("Crypto donation lookup unavailable:", error);
    return new Set<string>();
  }
}
