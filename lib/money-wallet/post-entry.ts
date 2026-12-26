import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { WalletEntryInput } from "@/types/money-wallet-types";

export const INSUFFICIENT_BALANCE = "Insufficient wallet balance";

/** How one entry of `amount` (always positive) moves the two balances. */
function balanceChange(type: WalletEntryInput["type"], amount: bigint) {
  if (type === "donation") return { available: 0n, pending: amount };
  if (type === "release") return { available: amount, pending: -amount };
  if (type === "withdrawal" || type === "clawback") {
    return { available: -amount, pending: 0n };
  }
  return { available: amount, pending: 0n };
}

/** Holds the wallet row until the transaction ends, so writers take turns. */
export const lockWallet = (tx: Prisma.TransactionClient, walletId: string) =>
  tx.moneyWallet.update({
    where: { id: walletId },
    data: { updatedAt: new Date() },
  });

/**
 * The only way a balance changes. Throws, rolling the transaction back, when a
 * `key` was already posted, or a withdrawal or release asks for more than there
 * is. Only a clawback may leave the available balance below zero.
 */
export async function applyWalletEntries(
  tx: Prisma.TransactionClient,
  walletId: string,
  entries: Omit<WalletEntryInput, "userId">[],
) {
  let available = 0n;
  let pending = 0n;
  let withdrawn = 0n;
  let released = 0n;
  for (const { type, amountKobo } of entries) {
    if (amountKobo <= 0n) throw new Error("Amount must be above zero");
    const change = balanceChange(type, amountKobo);
    available += change.available;
    pending += change.pending;
    if (type === "withdrawal") withdrawn += amountKobo;
    if (type === "release") released += amountKobo;
  }

  await tx.moneyWalletEntry.createMany({
    data: entries.map((entry) => ({ walletId, ...entry })),
  });
  const updated = await tx.moneyWallet.updateMany({
    where: {
      id: walletId,
      ...(withdrawn > 0n && { availableKobo: { gte: withdrawn } }),
      ...(released > 0n && { pendingKobo: { gte: released } }),
    },
    data: {
      availableKobo: { increment: available },
      pendingKobo: { increment: pending },
    },
  });
  if (updated.count === 0) throw new Error(INSUFFICIENT_BALANCE);
}

/** Posts one entry. Returns false when `key` was already posted. */
export async function postWalletEntry({
  userId,
  ...entry
}: WalletEntryInput): Promise<boolean> {
  const { id: walletId } = await prisma.moneyWallet.upsert({
    where: { userId },
    // Not empty: that makes Prisma use INSERT … ON CONFLICT, so two first
    // donations arriving together can't both try to create the wallet.
    update: { userId },
    create: { userId },
    select: { id: true },
  });

  try {
    await prisma.$transaction((tx) =>
      applyWalletEntries(tx, walletId, [entry]),
    );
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
