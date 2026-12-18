import "server-only";
import { prisma } from "@/lib/prisma";
import { fetchBreetDepositAssets, parseBreetLabel } from "@/lib/payments/breet";
import { createCryptoDonation } from "@/lib/donations/create-crypto-donation";
import { isUuid } from "@/lib/uuid";
import { creditedDonationNgn } from "@/lib/payments/breet-estimate";
import {
  breetEnvironment,
  normalizeVerifiedTrade,
  numberOrNull,
  providerGet,
} from "./breet-verification";

export async function processBreetTrade(
  id: string,
  event?: Record<string, any>,
) {
  const environment = breetEnvironment();
  const raw = await providerGet(
    `/trades/transactions/${encodeURIComponent(id)}`,
  );
  const trade = normalizeVerifiedTrade(raw);
  if (trade.id !== id) throw new Error("Breet trade ID mismatch");
  const assets = await fetchBreetDepositAssets();
  const asset = assets.find(
    (a) => a.id === trade.asset || a.identifier === trade.asset,
  );
  if (
    !asset ||
    asset.symbol.toUpperCase() !== "USDT" ||
    asset.network.toLowerCase() !== "solana"
  )
    throw new Error("Unsupported verified Breet asset");
  let intent = await prisma.cryptoPaymentIntent.findUnique({
    where: { environment_walletId: { environment, walletId: trade.walletId } },
  });
  let causeId: string | null;
  let donorId: string | null;
  if (intent) {
    if (intent.address !== trade.address || intent.assetId !== asset.id)
      throw new Error("Breet intent mismatch");
    causeId = intent.causeId;
    donorId = intent.donorId;
  } else {
    const wallet = await providerGet(
      `/trades/wallets/${encodeURIComponent(trade.walletId)}`,
    );
    if (
      wallet.id !== trade.walletId ||
      wallet.address !== trade.address ||
      (wallet.asset !== asset.id && wallet.identifier !== asset.identifier)
    )
      throw new Error("Breet wallet mismatch");
    const label = String(wallet.label || "");
    const parsed = parseBreetLabel(label);
    causeId = parsed.causeId;
    donorId = parsed.donorId;
    if (!causeId || !isUuid(causeId) || (donorId && !isUuid(donorId)))
      throw new Error(
        "Unattributable Breet wallet; manual reconciliation required",
      );
    const candidates = await prisma.cryptoPaymentIntent.findMany({
      where: {
        environment,
        causeId,
        donorId,
        assetId: asset.id,
        OR: [{ walletId: null }, { walletId: trade.walletId }],
      },
    });
    const candidate = candidates.find(
      (row) => label === row.label || label.endsWith(`_${row.label}`),
    );
    if (candidate) {
      if (candidate.address && candidate.address !== trade.address)
        throw new Error("Recovered intent address mismatch");
      intent = await prisma.cryptoPaymentIntent.update({
        where: { id: candidate.id },
        data: { walletId: trade.walletId, address: trade.address },
      });
    }
  }
  if (!causeId || !isUuid(causeId)) throw new Error("Invalid Breet campaign");
  if (event?.event === "trade.completed") {
    if (
      event.txHash !== trade.txHash ||
      event.destinationAddress !== trade.address ||
      (event.asset !== asset.id && event.asset !== asset.identifier) ||
      numberOrNull(event.cryptoAmount) !== trade.cryptoAmount ||
      numberOrNull(event.amountInUSD) !== trade.amountUsd ||
      numberOrNull(event.rate) !== trade.rate
    )
      throw new Error("Breet webhook disagrees with verified trade");
    if (trade.status !== "completed")
      throw new Error("Breet trade not yet completed");
  }
  if (!["pending", "flagged", "deleted", "completed"].includes(trade.status))
    throw new Error("Unknown Breet trade status");
  const completedEvent = event?.event === "trade.completed" ? event : undefined;
  const metadata = {
    environment,
    tradeId: id,
    intentId: intent?.id ?? null,
    status: trade.status,
    txHash: trade.txHash,
    address: trade.address,
    cryptoAmount: trade.cryptoAmount,
    amountUsd: trade.amountUsd,
    rate: trade.rate,
    feeUsd:
      numberOrNull(completedEvent?.feeAmountInUsd ?? raw.feeAmountInUsd) ??
      (numberOrNull(raw.feeAmount) === null
        ? undefined
        : Number(raw.feeAmount) / trade.rate),
    flagFeeUsd: numberOrNull(completedEvent?.flagFeeUSD) ?? undefined,
    markupPercent:
      numberOrNull(completedEvent?.markupPercent ?? raw.markupPercent) ??
      undefined,
    markupAmount:
      numberOrNull(completedEvent?.markupAmount ?? raw.markupAmount) ??
      undefined,
    amountSettled:
      numberOrNull(completedEvent?.amountSettled ?? raw.amountSettled) ??
      undefined,
  };
  if (trade.status !== "completed") {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`breet:${environment}:${id}`}, 0))::text`;
      const previous = await tx.breetDeposit.findUnique({
        where: { environment_tradeId: { environment, tradeId: id } },
      });
      if (
        previous?.status === "completed" ||
        previous?.status === "deleted" ||
        (previous?.status === "flagged" && trade.status === "pending")
      )
        return;
      await tx.breetDeposit.upsert({
        where: { environment_tradeId: { environment, tradeId: id } },
        create: metadata,
        update: metadata,
      });
      if (intent)
        await tx.cryptoPaymentIntent.updateMany({
          where: { id: intent.id, status: { not: "received" } },
          data: { status: trade.status },
        });
    });
    return { status: trade.status, donationId: null };
  }
  const donation = await createCryptoDonation(
    {
      cause_id: causeId,
      user_id: donorId,
      amount_in_naira: creditedDonationNgn(
        trade.amountUsd * trade.rate,
        intent?.requestedDonationAmount == null
          ? null
          : Number(intent.requestedDonationAmount),
        intent?.expectedCryptoAmount == null
          ? null
          : Number(intent.expectedCryptoAmount),
      ),
      amount_in_crypto: trade.cryptoAmount,
      status: "completed",
      tx_hash: id,
      tx_signature: trade.txHash,
      donor_wallet_address: trade.senderAddress,
      recipient_address: trade.address,
      network: "Solana Mainnet",
      currency: "USDT",
    },
    metadata,
    intent?.guestReceiptEmail,
  );
  return { status: "completed", donationId: donation.id };
}
