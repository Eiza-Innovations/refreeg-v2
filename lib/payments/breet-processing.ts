import "server-only";
import { prisma } from "@/lib/prisma";
import { safeFetch } from "@/lib/api/http-client";
import {
  getBreetEnv,
  getBreetHeaders,
  fetchBreetDepositAssets,
  parseBreetLabel,
} from "@/lib/payments/breet";
import { createCryptoDonation } from "@/actions/donations/crypto-actions";
import { isUuid } from "@/lib/uuid";
import { creditedDonationNgn } from "@/lib/payments/breet-estimate";
import { breetAccountFingerprint } from "@/lib/payments/breet-checkout";

export function breetEnvironment() {
  const environment = getBreetEnv();
  if (
    environment !== "production" &&
    (environment !== "sandbox" || process.env.BREET_ALLOW_SANDBOX !== "true")
  )
    throw new Error("Invalid Breet environment");
  return environment;
}

async function providerGet(path: string): Promise<Record<string, any>> {
  const headers = getBreetHeaders();
  if (!headers) throw new Error("Breet credentials missing");
  const response = await safeFetch(
    `${process.env.BREET_BASE_URL || "https://api.breet.io/v1"}${path}`,
    { headers, timeoutMs: 8000 },
  );
  if (!response.ok)
    throw new Error(`Breet verification unavailable (${response.status})`);
  const body = await response.json();
  if (
    !body?.success ||
    !body.data ||
    typeof body.data !== "object" ||
    Array.isArray(body.data)
  )
    throw new Error("Invalid Breet verification response");
  return body.data;
}

export function numberOrNull(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim()))
    return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function normalizeVerifiedTrade(raw: Record<string, any>) {
  const id = typeof raw.id === "string" ? raw.id : "";
  const address = raw.address ?? raw.destinationAddress;
  const walletId = raw.wallet;
  const txHash = raw.txHash;
  const cryptoAmount = numberOrNull(raw.cryptoReceived ?? raw.cryptoAmount);
  const amountUsd = numberOrNull(raw.amountInUSD ?? raw.amountReceived);
  const rate = numberOrNull(raw.rate);
  if (
    !id ||
    typeof address !== "string" ||
    !address ||
    typeof walletId !== "string" ||
    !walletId ||
    typeof txHash !== "string" ||
    !txHash ||
    typeof raw.asset !== "string" ||
    !raw.asset ||
    cryptoAmount === null ||
    cryptoAmount <= 0 ||
    amountUsd === null ||
    amountUsd <= 0 ||
    rate === null ||
    rate <= 0 ||
    !Number.isSafeInteger(Math.round(amountUsd * rate))
  )
    throw new Error("Incomplete verified Breet trade");
  return {
    id,
    address,
    walletId,
    txHash,
    asset: raw.asset,
    cryptoAmount,
    amountUsd,
    rate,
    status: String(raw.status),
    senderAddress:
      typeof raw.sourceAddress === "string"
        ? raw.sourceAddress
        : typeof raw.senderAddress === "string"
          ? raw.senderAddress
          : null,
  };
}

// Both webhooks and cron use this single authoritative lookup path.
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
  // Recover older addresses (and addresses created before a response was saved)
  // from the provider's wallet record, never from an unverified webhook label.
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
  );
  return { status: "completed", donationId: donation.id };
}

// A linked withdrawal can be valid even when the provider's autoSettlement
// metadata is false. The recipient fingerprint is checked separately below.
export function assertBreetWithdrawalIdentity(
  withdrawal: Record<string, any>,
  withdrawalId: string,
  tradeId: string,
) {
  if (
    withdrawal.id !== withdrawalId ||
    withdrawal.trade !== tradeId ||
    String(withdrawal.currency).toLowerCase() !== "ngn"
  ) {
    throw new Error("Withdrawal verification mismatch");
  }
}

export async function processBreetSettlement(event: Record<string, any>) {
  const environment = breetEnvironment();
  const eventTime = new Date(event.eventTime);
  if (
    !Number.isFinite(eventTime.getTime()) ||
    typeof event.id !== "string" ||
    !event.id
  )
    throw new Error("Invalid settlement event");
  if (event.event === "trade.settlement.failed") {
    const result = await processBreetTrade(event.id);
    if (result.status !== "completed")
      throw new Error("Settlement failure precedes completed trade");
    await prisma.breetDeposit.updateMany({
      where: {
        environment,
        tradeId: event.id,
        OR: [
          { settlementFailedAt: null },
          { settlementFailedAt: { lt: eventTime } },
        ],
      },
      data: { settlementFailedAt: eventTime },
    });
    return;
  }
  if (!event.trade) return; // unrelated withdrawal
  if (typeof event.trade !== "string")
    throw new Error("Invalid linked trade ID");
  const withdrawal = await providerGet(
    `/payments/withdrawal/${encodeURIComponent(event.id)}`,
  );
  assertBreetWithdrawalIdentity(withdrawal, event.id, event.trade);
  const status = String(withdrawal.status);
  if (
    !["pending", "processing", "completed", "reversed", "rejected"].includes(
      status,
    )
  )
    throw new Error("Unknown withdrawal status");
  // Recover authenticated completed-event metadata during settlement retries.
  const completed = await prisma.breetWebhookEvent.findFirst({
    where: {
      environment,
      processedAt: { not: null },
      AND: [
        { payload: { path: ["id"], equals: event.trade } },
        { payload: { path: ["event"], equals: "trade.completed" } },
      ],
    },
    orderBy: { receivedAt: "desc" },
  });
  const result = await processBreetTrade(
    event.trade,
    completed?.payload as Record<string, any> | undefined,
  );
  if (result.status !== "completed")
    throw new Error("Withdrawal precedes completed trade");
  const deposit = await prisma.breetDeposit.findUnique({
    where: { environment_tradeId: { environment, tradeId: event.trade } },
  });
  if (!deposit?.intentId)
    throw new Error(
      "Settlement beneficiary unavailable; manual review required",
    );
  {
    const intent = await prisma.cryptoPaymentIntent.findUnique({
      where: { id: deposit.intentId },
    });
    if (
      !intent ||
      intent.environment !== environment ||
      !process.env.AUTH_SECRET ||
      !/^\d{10}$/.test(String(withdrawal.meta?.accountNumber || "")) ||
      String(withdrawal.meta?.bankId) !== intent.bankId ||
      breetAccountFingerprint(
        environment,
        intent.bankId,
        String(withdrawal.meta?.accountNumber || ""),
        process.env.AUTH_SECRET || "",
      ) !== intent.accountFingerprint
    )
      throw new Error(
        "Settlement beneficiary mismatch; manual review required",
      );
  }
  const data = {
    environment,
    withdrawalId: event.id,
    tradeId: event.trade as string,
    status,
    currency: "NGN",
    payoutAmount: numberOrNull(withdrawal.payoutAmount) ?? undefined,
    fee: numberOrNull(withdrawal.fee ?? withdrawal.meta?.fee) ?? undefined,
    eventTime: new Date(withdrawal.updatedAt || event.eventTime),
  };
  if (!Number.isFinite(data.eventTime.getTime()))
    throw new Error("Invalid withdrawal timestamp");
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`breet-withdrawal:${environment}:${event.id}`}, 0))::text`;
    const where = {
      environment_withdrawalId: {
        environment,
        withdrawalId: event.id as string,
      },
    };
    const previous = await tx.breetSettlement.findUnique({ where });
    if (
      previous &&
      (previous.eventTime >= data.eventTime ||
        (["completed", "reversed", "rejected"].includes(previous.status) &&
          ["pending", "processing"].includes(status)))
    )
      return;
    await tx.breetSettlement.upsert({ where, create: data, update: data });
  });
}

// Use the documented size/page parameters, not the legacy limit alias.
export async function listCompletedBreetTrades(
  page: number,
): Promise<string[]> {
  const headers = getBreetHeaders();
  if (!headers) throw new Error("Breet credentials missing");
  const assets = await fetchBreetDepositAssets();
  const asset = assets.find(
    (a) =>
      a.symbol.toUpperCase() === "USDT" && a.network.toLowerCase() === "solana",
  );
  if (!asset?.id) throw new Error("USDT Solana asset unavailable");
  const params = new URLSearchParams({
    page: String(page),
    size: "50",
    status: "completed",
    assetId: asset.id,
  });
  const response = await safeFetch(
    `${process.env.BREET_BASE_URL || "https://api.breet.io/v1"}/trades/transactions?${params}`,
    { headers, timeoutMs: 8000 },
  );
  if (!response.ok)
    throw new Error(`Breet transaction listing failed (${response.status})`);
  const payload = await response.json();
  if (!payload?.success || !Array.isArray(payload.data))
    throw new Error("Invalid Breet transaction listing");
  return payload.data
    .filter(
      (row: any) =>
        row?.status === "completed" && typeof row.id === "string" && row.id,
    )
    .map((row: any) => row.id);
}
