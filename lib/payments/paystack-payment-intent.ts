import "server-only";
import { prisma } from "@/lib/prisma";
import type { TransactionData } from "@/types";
import type {
  PaystackIntentTarget,
  VerifiedPaystackTx,
} from "@/types/payment-types";

/** Never throws: the checkout already exists, so the donor must still reach it. */
export async function savePaystackPaymentIntent(
  reference: string,
  data: TransactionData,
  target: PaystackIntentTarget,
): Promise<void> {
  try {
    await prisma.paystack_payment_intents.create({
      data: {
        reference,
        ...target,
        amount: data.amount,
        tip_amount: data.tipAmount ?? 0,
        is_international: Boolean(data.isInternational),
        donor_name: data.full_name || null,
        donor_email: data.email ?? "",
        message: data.message || null,
        is_anonymous: Boolean(data.isAnonymous),
        referrer_code: data.referrer_code || null,
      },
    });
  } catch (error) {
    console.error(`[Paystack] Intent not saved for ${reference}:`, error);
  }
}

/** The saved checkout, shaped like the metadata we send Paystack. */
export async function findPaystackIntentMetadata(reference: string) {
  const intent = await prisma.paystack_payment_intents.findUnique({
    where: { reference },
    select: {
      cause_id: true,
      api_campaign_id: true,
      user_id: true,
      amount: true,
      tip_amount: true,
      is_international: true,
      donor_name: true,
      donor_email: true,
      message: true,
      is_anonymous: true,
      referrer_code: true,
    },
  });
  if (!intent) return null;

  const metadata: NonNullable<VerifiedPaystackTx["metadata"]> = {
    fee_policy: "independent-v1",
    is_international: intent.is_international,
    cause_id: intent.cause_id ?? undefined,
    user_id: intent.user_id ?? undefined,
    amount: Number(intent.amount),
    tip_amount: Number(intent.tip_amount),
    customer_name: intent.donor_name ?? "",
    email: intent.donor_email,
    message: intent.message ?? "",
    is_anonymous: intent.is_anonymous,
    ref_v1: intent.referrer_code ?? undefined,
  };
  return { metadata, apiCampaignId: intent.api_campaign_id };
}
