import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { alertWallet } from "@/lib/money-wallet/alert";
import { applyWalletEntries } from "@/lib/money-wallet/post-entry";
import Paystack from "@/services/paystack";

/** A transfer Paystack never received still has no record after this long. */
const NEVER_SENT_AFTER_MS = 10 * 60_000;

const findForLedger = (tx: Prisma.TransactionClient, reference: string) =>
  tx.withdrawal.findUniqueOrThrow({
    where: { reference },
    select: { walletId: true, amountKobo: true, bankName: true },
  });

/**
 * Applies Paystack's final word on a transfer. A failed or reversed one returns
 * the whole amount, fee included. Repeats change nothing.
 */
export async function settleWithdrawal(
  reference: string,
  outcome: "success" | "failed" | "reversed",
) {
  const current = await prisma.withdrawal.findUnique({
    where: { reference },
    select: { status: true },
  });
  if (!current) return;
  if (outcome === "success" && current.status === "failed") {
    return redebitSentTransfer(reference);
  }

  await prisma.$transaction(async (tx) => {
    const status = outcome === "success" ? "success" : "failed";
    const changed = await tx.withdrawal.updateMany({
      where: {
        reference,
        // Paystack can reverse a transfer it first reported as successful.
        status:
          outcome === "reversed" ? { in: ["pending", "success"] } : "pending",
      },
      data: { status },
    });
    if (changed.count === 0 || status === "success") return;

    const withdrawal = await findForLedger(tx, reference);
    const earlier = await tx.moneyWalletEntry.count({
      where: {
        walletId: withdrawal.walletId,
        key: { startsWith: `reversal:${reference}` },
      },
    });
    await applyWalletEntries(tx, withdrawal.walletId, [
      {
        type: "reversal",
        amountKobo: withdrawal.amountKobo,
        key: `reversal:${reference}${earlier ? `:${earlier}` : ""}`,
        title: `Returned · transfer to ${withdrawal.bankName} failed`,
      },
    ]);
  });
}

/**
 * A "success" for a withdrawal already returned to the wallet would pay the
 * creator twice. Paystack is asked again, in case the event is simply old.
 */
async function redebitSentTransfer(reference: string) {
  const { status } = await Paystack.verifyTransfer(reference);
  if (status !== "success") return;

  const redebited = await prisma.$transaction(async (tx) => {
    const changed = await tx.withdrawal.updateMany({
      where: { reference, status: "failed" },
      data: { status: "success" },
    });
    if (changed.count === 0) return false;

    const withdrawal = await findForLedger(tx, reference);
    await applyWalletEntries(tx, withdrawal.walletId, [
      {
        type: "clawback",
        amountKobo: withdrawal.amountKobo,
        key: `redebit:${reference}`,
        title: `Transfer to ${withdrawal.bankName} went through after all`,
      },
    ]);
    return true;
  });

  if (redebited) {
    await alertWallet(
      `Transfer ${reference} succeeded after being marked failed; the wallet was debited again`,
    );
  }
}

/** Catches up on transfers whose webhook never arrived, one user's or all. */
export async function reconcileWithdrawals(userId?: string) {
  const pending = await prisma.withdrawal.findMany({
    where: {
      ...(userId && { wallet: { userId } }),
      status: "pending",
      createdAt: { lte: new Date(Date.now() - 60_000) },
    },
    orderBy: { createdAt: "asc" },
    take: userId ? 5 : 200,
    select: { reference: true, createdAt: true },
  });

  for (const { reference, createdAt } of pending) {
    try {
      const transfer = await Paystack.verifyTransfer(reference);
      if (
        transfer.status === "success" ||
        transfer.status === "failed" ||
        transfer.status === "reversed"
      ) {
        await settleWithdrawal(reference, transfer.status);
      } else if (
        ["abandoned", "rejected", "blocked"].includes(transfer.status)
      ) {
        // Paystack gave up before sending, so nothing left the account.
        await settleWithdrawal(reference, "failed");
      } else if (
        transfer.status === "not_found" &&
        Date.now() - createdAt.getTime() > NEVER_SENT_AFTER_MS
      ) {
        await settleWithdrawal(reference, "failed");
      }
    } catch (error) {
      console.error(`[Wallet] Could not verify ${reference}:`, error);
    }
  }
}
