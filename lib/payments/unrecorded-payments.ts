import "server-only";
import { prisma } from "@/lib/prisma";
import { isTerminalChargeFailure } from "@/lib/payments/webhook-outcomes";
import type { UnrecordedPaymentInput } from "@/types/payment-types";

/**
 * Keeps a paid charge we will never record visible to admins. Only the first
 * report of a reference emails them; a failed write throws so the webhook
 * is redelivered.
 */
export async function flagUnrecordedPayment(payment: UnrecordedPaymentInput) {
  const { reason } = payment;
  const wasNeverPaid = reason === "not_success" || reason === "not_successful";
  if (wasNeverPaid || !isTerminalChargeFailure(reason)) return;

  const { count } = await prisma.unrecordedPayment.createMany({
    data: [payment],
    skipDuplicates: true,
  });
  if (count === 0) return;

  // Lazy: services/mail drags the auth stack into every webhook import.
  const { sendUnrecordedPaymentAdminNotification } =
    await import("@/services/mail");
  await sendUnrecordedPaymentAdminNotification(payment).catch((error) =>
    console.error(
      `Unrecorded payment email failed: ${payment.reference}`,
      error,
    ),
  );
}
