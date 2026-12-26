import "server-only";
import { prisma } from "@/lib/prisma";
import { alertWallet } from "@/lib/money-wallet/alert";
import { formatKobo } from "@/lib/money-wallet/amounts";
import Paystack from "@/services/paystack";
import type { WalletDriftRow } from "@/types/money-wallet-types";

const DRIFT_WINDOW_MS = 24 * 60 * 60_000;

/**
 * Two checks: each balance that changed today equals the sum of its entries,
 * and Paystack holds at least what creators are owed.
 */
export async function auditWallets() {
  const problems: string[] = [];

  // Only wallets that moved lately, so the scan stays small as history grows.
  // One statement, so both sides are read at the same moment.
  const since = new Date(Date.now() - DRIFT_WINDOW_MS);
  const drifted = await prisma.$queryRaw<WalletDriftRow[]>`
    SELECT w.id::text AS id
    FROM money_wallets w
    LEFT JOIN money_wallet_entries e ON e.wallet_id = w.id
    WHERE w.updated_at >= ${since}
    GROUP BY w.id
    HAVING w.available_kobo <> COALESCE(SUM(CASE
             WHEN e.type::text IN ('release', 'reversal', 'restore') THEN e.amount_kobo
             WHEN e.type::text IN ('withdrawal', 'clawback') THEN -e.amount_kobo
             ELSE 0 END), 0)
        OR w.pending_kobo <> COALESCE(SUM(CASE
             WHEN e.type::text = 'donation' THEN e.amount_kobo
             WHEN e.type::text = 'release' THEN -e.amount_kobo
             ELSE 0 END), 0)`;
  for (const { id } of drifted) {
    problems.push(`Wallet ${id} does not match its own entries`);
  }

  const [available, pending, sending, held] = await Promise.all([
    // A creator in debt is owed nothing, so negatives are left out.
    prisma.moneyWallet.aggregate({
      where: { availableKobo: { gt: 0 } },
      _sum: { availableKobo: true },
    }),
    prisma.moneyWallet.aggregate({ _sum: { pendingKobo: true } }),
    prisma.withdrawal.aggregate({
      where: { status: "pending" },
      _sum: { netKobo: true },
    }),
    Paystack.getBalanceKobo(),
  ]);
  const owed =
    Number(available._sum.availableKobo ?? 0) +
    Number(pending._sum.pendingKobo ?? 0) +
    Number(sending._sum.netKobo ?? 0);
  if (held < owed) {
    problems.push(
      `Paystack balance ${formatKobo(held)} is below the ${formatKobo(owed)} owed to creators`,
    );
  }

  for (const problem of problems) await alertWallet(problem);
  return problems;
}
