import "server-only";
import { prisma } from "@/lib/prisma";
import { HOLD_HOURS } from "@/lib/money-wallet/config";
import { applyWalletEntries, lockWallet } from "@/lib/money-wallet/post-entry";

/** Moves donations past the hold from pending to available, all or none. */
export async function releaseSettledDonations(userId: string) {
  const wallet = await prisma.moneyWallet.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!wallet) return;

  await prisma.$transaction(async (tx) => {
    await lockWallet(tx, wallet.id);
    const due = await tx.moneyWalletEntry.updateManyAndReturn({
      where: {
        walletId: wallet.id,
        type: "donation",
        releasedAt: null,
        createdAt: { lte: new Date(Date.now() - HOLD_HOURS * 3_600_000) },
      },
      data: { releasedAt: new Date() },
      select: { key: true, title: true, amountKobo: true },
    });
    if (due.length === 0) return;

    await applyWalletEntries(
      tx,
      wallet.id,
      due.map(({ key, title, amountKobo }) => ({
        type: "release",
        key: `release:${key}`,
        title,
        amountKobo,
      })),
    );
  });
}
