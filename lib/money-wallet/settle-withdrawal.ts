import "server-only";
import { prisma } from "@/lib/prisma";
import { applyWalletEntry } from "@/lib/money-wallet/post-entry";
import Paystack from "@/services/paystack";

/** A transfer Paystack never received still has no record after this long. */
const NEVER_SENT_AFTER_MS = 10 * 60_000;

/**
 * Applies Paystack's final word on a transfer. A failed or reversed one returns
 * the whole amount, fee included. Repeats change nothing.
 */
export async function settleWithdrawal(
  reference: string,
  outcome: "success" | "failed" | "reversed",
) {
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

    const withdrawal = await tx.withdrawal.findUniqueOrThrow({
      where: { reference },
      select: { walletId: true, amountKobo: true, bankName: true },
    });
    await applyWalletEntry(tx, withdrawal.walletId, {
      type: "reversal",
      amountKobo: withdrawal.amountKobo,
      key: `reversal:${reference}`,
      title: `Returned · transfer to ${withdrawal.bankName} failed`,
    });
  });
}

/** Catches up on transfers whose webhook never arrived. */
export async function reconcileWithdrawals(userId: string) {
  const pending = await prisma.withdrawal.findMany({
    where: {
      wallet: { userId },
      status: "pending",
      createdAt: { lte: new Date(Date.now() - 60_000) },
    },
    take: 5,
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
