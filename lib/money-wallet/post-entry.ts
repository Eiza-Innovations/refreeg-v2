import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { WalletEntryInput } from "@/types/money-wallet-types";

/** How one entry of `amount` (always positive) moves the two balances. */
function balanceChange(type: WalletEntryInput["type"], amount: bigint) {
  if (type === "donation") return { available: 0n, pending: amount };
  if (type === "release") return { available: amount, pending: -amount };
  if (type === "withdrawal") return { available: -amount, pending: 0n };
  return { available: amount, pending: 0n };
}

/**
 * The only way a balance changes. Returns false when `key` was already posted.
 * Throws, writing nothing, when a balance would go below zero.
 */
export async function postWalletEntry({
  userId,
  type,
  amountKobo,
  key,
  title,
}: WalletEntryInput): Promise<boolean> {
  if (amountKobo <= 0n) throw new Error("Amount must be above zero");

  const { available, pending } = balanceChange(type, amountKobo);
  const { id: walletId } = await prisma.moneyWallet.upsert({
    where: { userId },
    update: {},
    create: { userId },
    select: { id: true },
  });

  try {
    await prisma.$transaction(async (tx) => {
      await tx.moneyWalletEntry.create({
        data: { walletId, type, amountKobo, key, title },
      });
      const updated = await tx.moneyWallet.updateMany({
        where: {
          id: walletId,
          availableKobo: { gte: -available },
          pendingKobo: { gte: -pending },
        },
        data: {
          availableKobo: { increment: available },
          pendingKobo: { increment: pending },
        },
      });
      if (updated.count === 0) throw new Error("Insufficient wallet balance");
    });
    return true;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return false;
    }
    throw error;
  }
}
