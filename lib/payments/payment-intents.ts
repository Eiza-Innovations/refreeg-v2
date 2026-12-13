import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PaymentIntentError } from "@/lib/payments/payment-intent-error";

/** Must succeed before the donor can pay, so a failure here is thrown. */
export async function savePaymentIntent(
  reference: string,
  metadata: Record<string, unknown>,
) {
  // JSON round trip drops `undefined`, which Prisma rejects inside Json.
  const stored = JSON.parse(JSON.stringify(metadata));
  try {
    await prisma.paymentIntent.upsert({
      where: { reference },
      create: { reference, metadata: stored },
      update: { metadata: stored },
    });
  } catch (error) {
    console.error(`Payment intent not saved: ${reference}`, error);
    throw new PaymentIntentError(error);
  }
}

function parseMetadata(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "string") return (raw as Record<string, unknown>) ?? {};
  try {
    return parseMetadata(JSON.parse(raw));
  } catch {
    return {};
  }
}

/** Our stored values win over whatever the provider echoed back. */
export async function restorePaymentMetadata(
  reference: string,
  providerMetadata: unknown,
) {
  const intent = await prisma.paymentIntent.findUnique({
    where: { reference },
    select: { metadata: true },
  });

  return {
    ...parseMetadata(providerMetadata),
    ...parseMetadata(intent?.metadata),
  };
}

/**
 * Drops the donor's personal details once the charge is recorded. The rest of
 * the row stays: a repeat webhook still needs it to recognise the charge when
 * the provider lost our metadata. Never throws, the money is already recorded.
 */
export async function clearDonorDetails(reference: string) {
  try {
    const intent = await prisma.paymentIntent.findUnique({
      where: { reference },
      select: { metadata: true },
    });
    if (!intent) return;

    const { email, customer_name, message, ...routing } = parseMetadata(
      intent.metadata,
    );
    await prisma.paymentIntent.update({
      where: { reference },
      data: { metadata: routing as Prisma.InputJsonObject },
    });
  } catch (error) {
    console.error(`Donor details not cleared: ${reference}`, error);
  }
}
