import "server-only";
import { prisma } from "@/lib/prisma";
import { HOLD_HOURS } from "@/lib/money-wallet/config";
import { postWalletEntry } from "@/lib/money-wallet/post-entry";

/** Moves donations past the hold from pending to available. */
export async function releaseSettledDonations(userId: string) {
  const due = await prisma.moneyWalletEntry.findMany({
    where: {
      wallet: { userId },
      type: "donation",
      releasedAt: null,
      createdAt: { lte: new Date(Date.now() - HOLD_HOURS * 3_600_000) },
    },
    take: 100,
    select: { id: true, key: true, title: true, amountKobo: true },
  });

  for (const donation of due) {
    await postWalletEntry({
      userId,
      type: "release",
      amountKobo: donation.amountKobo,
      key: `release:${donation.key}`,
      title: donation.title,
    });
    await prisma.moneyWalletEntry.update({
      where: { id: donation.id },
      data: { releasedAt: new Date() },
    });
  }
}
