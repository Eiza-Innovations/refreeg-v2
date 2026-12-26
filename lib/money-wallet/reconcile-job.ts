import "server-only";
import { prisma } from "@/lib/prisma";
import { alertWallet } from "@/lib/money-wallet/alert";
import { auditWallets } from "@/lib/money-wallet/audit";
import { reconcileWithdrawals } from "@/lib/money-wallet/settle-withdrawal";
import { syncChargeReturns } from "@/lib/money-wallet/sync-returns";
import Paystack from "@/services/paystack";

const STUCK_AFTER_MS = 60 * 60_000;

/** Catches refunds and disputes whose webhook never arrived. */
async function reconcileReturns() {
  const [refunds, disputes] = await Promise.all([
    Paystack.listRefunds(),
    Paystack.listDisputes(),
  ]);
  const references = new Set(
    [
      ...refunds.map((refund) => refund.transaction_reference),
      ...disputes.map((dispute) => dispute.transaction?.reference),
    ].filter((reference): reference is string => Boolean(reference)),
  );
  const credited = await prisma.moneyWalletEntry.findMany({
    where: { key: { in: [...references].map((r) => `donation:${r}`) } },
    select: { key: true },
  });

  for (const { key } of credited) {
    const reference = key.slice("donation:".length);
    try {
      await syncChargeReturns(reference);
    } catch (error) {
      console.error(`[Wallet] Could not sync returns for ${reference}:`, error);
    }
  }
}

/** Everything that keeps wallets right when a webhook is lost. */
export async function runWalletReconciliation() {
  await reconcileWithdrawals();
  const stuck = await prisma.withdrawal.count({
    where: {
      status: "pending",
      createdAt: { lte: new Date(Date.now() - STUCK_AFTER_MS) },
    },
  });
  if (stuck > 0) {
    await alertWallet(
      `Withdrawals pending for over an hour: ${stuck}. Check Paystack transfers`,
    );
  }
  await reconcileReturns();
  return { stuck, problems: await auditWallets() };
}
