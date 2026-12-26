import "server-only";
import { prisma } from "@/lib/prisma";
import type { WalletSummary } from "@/types/money-wallet-types";

/** Callers pass the session user's id; this does no authorisation of its own. */
export async function getWalletSummary(userId: string): Promise<WalletSummary> {
  const [wallet, profile] = await Promise.all([
    prisma.moneyWallet.findUnique({
      where: { userId },
      select: {
        availableKobo: true,
        pendingKobo: true,
        withdrawals: {
          where: { status: "pending" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { netKobo: true, bankName: true, last4: true },
        },
        entries: {
          // A release only moves money from pending to available.
          where: { type: { not: "release" } },
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            id: true,
            type: true,
            amountKobo: true,
            title: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { bankName: true, accountNumber: true, accountName: true },
    }),
  ]);

  const sent = wallet?.withdrawals[0];

  return {
    sending: sent
      ? { ...sent, netKobo: Number(sent.netKobo), accountName: null }
      : null,
    availableKobo: Number(wallet?.availableKobo ?? 0),
    pendingKobo: Number(wallet?.pendingKobo ?? 0),
    movements: (wallet?.entries ?? []).map((entry) => ({
      ...entry,
      amountKobo: Number(entry.amountKobo),
      createdAt: entry.createdAt.toISOString(),
    })),
    payoutAccount:
      profile?.bankName && profile.accountNumber
        ? {
            bankName: profile.bankName,
            last4: profile.accountNumber.slice(-4),
            accountName: profile.accountName,
          }
        : null,
  };
}
