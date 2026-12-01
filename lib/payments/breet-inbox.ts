import "server-only";
import { prisma } from "@/lib/prisma";
import {
  breetEnvironment,
  processBreetTrade,
  processBreetSettlement,
} from "@/lib/payments/breet-processing";

const depositEvents = [
  "trade.pending",
  "trade.flagged",
  "trade.deleted",
  "trade.completed",
];
const withdrawalEvents = [
  "withdrawal.pending",
  "withdrawal.processing",
  "withdrawal.completed",
  "withdrawal.reversed",
  "withdrawal.rejected",
];
const allowedFields = [
  "id",
  "event",
  "eventId",
  "eventTime",
  "trade",
  "asset",
  "destinationAddress",
  "txHash",
  "cryptoAmount",
  "amountInUSD",
  "rate",
  "feeAmountInUsd",
  "flagFeeUSD",
  "markupPercent",
  "markupAmount",
  "amountSettled",
];

export function isBreetTrackedEvent(event: string) {
  return (
    depositEvents.includes(event) ||
    withdrawalEvents.includes(event) ||
    event === "trade.settlement.failed"
  );
}

// Called only after the request IP and webhook secret have been verified.
// Retain the minimal fields required to replay verification, not bank details,
// secrets, sender PII or the full request body.
export async function enqueueBreetEvent(raw: Record<string, unknown>) {
  if (
    typeof raw.id !== "string" ||
    !raw.id ||
    typeof raw.event !== "string" ||
    !isBreetTrackedEvent(raw.event)
  )
    throw new Error("Invalid Breet event");
  const environment = breetEnvironment();
  const eventId =
    typeof raw.eventId === "string" && raw.eventId
      ? raw.eventId
      : `${raw.id}:${raw.event}:${typeof raw.eventTime === "string" ? raw.eventTime : "legacy"}`;
  const payload: Record<string, string | number | boolean> = {};
  for (const field of allowedFields) {
    const value = raw[field];
    if (
      typeof value === "string" ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value))
    )
      payload[field] = value;
  }
  await prisma.breetWebhookEvent.upsert({
    where: { environment_eventId: { environment, eventId } },
    create: { environment, eventId, payload },
    update: {},
  });
  return eventId;
}

export async function attemptBreetEvent(eventId: string): Promise<boolean> {
  const environment = breetEnvironment();
  const where = { environment_eventId: { environment, eventId } };
  const row = await prisma.breetWebhookEvent.findUnique({ where });
  if (!row || row.processedAt) return true;
  const payload = row.payload as Record<string, any>;
  try {
    if (
      payload.event === "trade.settlement.failed" ||
      withdrawalEvents.includes(payload.event)
    )
      await processBreetSettlement(payload);
    else if (depositEvents.includes(payload.event))
      await processBreetTrade(payload.id, payload);
    await prisma.breetWebhookEvent.updateMany({
      where: { environment, eventId, processedAt: null },
      data: {
        processedAt: new Date(),
        lastError: null,
        attempts: { increment: 1 },
      },
    });
    return true;
  } catch (error) {
    // Do not discard failed verifications. Retry from the cron job, with backoff.
    // Avoid retaining raw Prisma errors or provider responses in the ledger.
    const delay = Math.min(
      60 * 60_000,
      60_000 * 2 ** Math.min(row.attempts, 6),
    );
    await prisma.breetWebhookEvent.updateMany({
      where: { environment, eventId, processedAt: null },
      data: {
        attempts: { increment: 1 },
        nextAttemptAt: new Date(Date.now() + delay),
        lastError:
          "Verification or reconciliation failed; inspect restricted server logs",
      },
    });
    console.error("[Breet] Event pending reconciliation", {
      eventId,
      reason:
        error instanceof Error
          ? error.message.split("\n")[0].slice(0, 180)
          : "Unknown error",
    });
    return false;
  }
}

export async function retryBreetEvents(limit = 10) {
  const rows = await prisma.breetWebhookEvent.findMany({
    where: {
      environment: breetEnvironment(),
      processedAt: null,
      nextAttemptAt: { lte: new Date() },
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
    select: { eventId: true },
  });
  let processed = 0;
  for (const row of rows) if (await attemptBreetEvent(row.eventId)) processed++;
  return { attempted: rows.length, processed };
}
