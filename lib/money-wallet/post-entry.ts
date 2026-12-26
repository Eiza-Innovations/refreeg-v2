import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { WalletEntryInput } from "@/types/money-wallet-types";

/** How one entry of `amount` (always positive) moves the two balances. */
function balanceChange(type: WalletEntryInput["type"], amount: bigint) {
  if (type === "donation") return { available: 0n, pending: amount };
  if (type === "release") return { available: amount, pending: -amount };
  if (type === "withdrawal" || type === "clawback") {
    return { available: -amount, pending: 0n };
  }
  return { available: amount, pending: 0n };
}

/**
 * The only way a balance changes. Throws, rolling the transaction back, when
 * `key` was already posted, or a withdrawal or release asks for more than there
 * is. Only a clawback may leave the available balance below zero.
 */
export async function applyWalletEntry(
  tx: Prisma.TransactionClient,
  walletId: string,
  { type, amountKobo, key, title }: Omit<WalletEntryInput, "userId">,
) {
  if (amountKobo <= 0n) throw new Error("Amount must be above zero");

  const { available, pending } = balanceChange(type, amountKobo);
  await tx.moneyWalletEntry.create({
    data: { walletId, type, amountKobo, key, title },
  });
  const updated = await tx.moneyWallet.updateMany({
    where: {
      id: walletId,
      ...(type === "withdrawal" && { availableKobo: { gte: amountKobo } }),
      ...(type === "release" && { pendingKobo: { gte: amountKobo } }),
    },
    data: {
      availableKobo: { increment: available },
      pendingKobo: { increment: pending },
    },
  });
  if (updated.count === 0) throw new Error("Insufficient wallet balance");
}

/** Posts one entry. Returns false when `key` was already posted. */
export async function postWalletEntry({
  userId,
  ...entry
}: WalletEntryInput): Promise<boolean> {
  const { id: walletId } = await prisma.moneyWallet.upsert({
    where: { userId },
    update: {},
    create: { userId },
    select: { id: true },
  });

  try {
    await prisma.$transaction((tx) => applyWalletEntry(tx, walletId, entry));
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
