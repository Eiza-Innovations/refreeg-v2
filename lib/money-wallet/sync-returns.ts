import "server-only";
import { prisma } from "@/lib/prisma";
import { alertWallet } from "@/lib/money-wallet/alert";
import { formatKobo } from "@/lib/money-wallet/amounts";
import { applyWalletEntries, lockWallet } from "@/lib/money-wallet/post-entry";
import { koboToReturn } from "@/lib/money-wallet/returns";
import Paystack from "@/services/paystack";

/**
 * Makes a wallet match Paystack's refunds and disputes for one charge. It reads
 * the current state instead of trusting an event, so repeated and out-of-order
 * webhooks change nothing.
 */
export async function syncChargeReturns(reference: string) {
  const donation = await prisma.moneyWalletEntry.findUnique({
    where: { key: `donation:${reference}` },
    select: { id: true, walletId: true, amountKobo: true, title: true },
  });
  const charge = await Paystack.verifyTransactionFull(reference);
  if (!donation) {
    const owed =
      charge.metadata?.settlement === "wallet" &&
      !charge.subaccount?.subaccount_code;
    // Throwing makes Paystack retry, by which time the credit should exist.
    if (owed) throw new Error(`Charge ${reference} is not credited yet`);
    return;
  }

  const [refunds, disputes] = await Promise.all([
    Paystack.listRefunds(charge.id),
    Paystack.listDisputes(charge.id),
  ]);
  const { walletId, amountKobo } = donation;
  const target = BigInt(koboToReturn(Number(amountKobo), refunds, disputes));
  const prefix = `return:${reference}:`;

  const taken = await prisma.$transaction(async (tx) => {
    // Two syncs of one charge must run one after the other.
    await lockWallet(tx, walletId);
    const posted = await tx.moneyWalletEntry.findMany({
      where: { walletId, key: { startsWith: prefix } },
      select: { type: true, amountKobo: true },
    });
    const already = posted.reduce(
      (total, entry) =>
        total +
        (entry.type === "clawback" ? entry.amountKobo : -entry.amountKobo),
      0n,
    );
    const change = target - already;
    if (change === 0n) return 0n;

    const releaseKey = `release:donation:${reference}`;
    const released = await tx.moneyWalletEntry.findUnique({
      where: { key: releaseKey },
      select: { id: true },
    });
    // Money still on hold is released first, so it is only ever taken from
    // the available balance.
    if (!released) {
      await applyWalletEntries(tx, walletId, [
        { type: "release", amountKobo, key: releaseKey, title: donation.title },
      ]);
      await tx.moneyWalletEntry.update({
        where: { id: donation.id },
        data: { releasedAt: new Date() },
      });
    }
    const takingBack = change > 0n;
    await applyWalletEntries(tx, walletId, [
      {
        type: takingBack ? "clawback" : "restore",
        amountKobo: takingBack ? change : -change,
        key: `${prefix}${posted.length}`,
        title: `${takingBack ? "Refunded or disputed" : "Returned to you"} · ${donation.title}`,
      },
    ]);
    return change;
  });

  if (taken > 0n) {
    const wallet = await prisma.moneyWallet.findUniqueOrThrow({
      where: { id: walletId },
      select: { availableKobo: true },
    });
    await alertWallet(
      `${formatKobo(Number(taken))} taken back for charge ${reference}` +
        (wallet.availableKobo < 0n
          ? `; the creator now owes ${formatKobo(Number(-wallet.availableKobo))}`
          : ""),
    );
  }
}
