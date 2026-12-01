import "server-only";
import { prisma } from "@/lib/prisma";
import { breetAccountFingerprint } from "@/lib/payments/breet-checkout";
import { processBreetTrade } from "./breet-deposits";
import {
  breetEnvironment,
  numberOrNull,
  providerGet,
} from "./breet-verification";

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
  if (!event.trade) return;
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
