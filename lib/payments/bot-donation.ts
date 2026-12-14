import "server-only";
import { expectedKoboFor } from "@/lib/payments/charge-amount";
import { parseBooleanMeta } from "@/lib/payments/fee-breakdown";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import type { VerifiedPaystackTx } from "@/types/payment-types";
import { dispatchWebhook } from "@/utils/api-bot/webhook-utils";

const donationSelect = {
  id: true,
  amount: true,
  status: true,
  paystack_reference: true,
  created_at: true,
} as const;

/** Bot checkouts send their API campaign id as `cause_id`. */
export async function findBotCampaign(id: unknown) {
  if (!isUuid(id)) return null;
  return prisma.api_campaigns.findUnique({
    where: { id },
    select: { id: true, developer_id: true },
  });
}

/** Records a paid bot charge. Safe to repeat: only the first call writes and notifies. */
export async function recordBotDonation(
  reference: string,
  transaction: VerifiedPaystackTx,
  metadata: NonNullable<VerifiedPaystackTx["metadata"]>,
  developerId: string,
) {
  const amount = Number(metadata.amount);
  const tipAmount = Number(metadata.tip_amount || 0);
  const check = expectedKoboFor(
    { ...transaction, metadata },
    amount,
    tipAmount,
  );
  if (!check.ok) return { ok: false as const, reason: "amount_mismatch" };

  const campaignId = String(metadata.cause_id);
  const donorName = String(metadata.customer_name || "");
  const donorEmail = String(metadata.email || "");

  let donation;
  try {
    donation = await prisma.$transaction(async (tx) => {
      const created = await tx.api_donations.create({
        data: {
          api_campaign_id: campaignId,
          amount,
          tip_amount: tipAmount,
          donor_name: donorName,
          donor_email: donorEmail,
          message: String(metadata.message || ""),
          is_anonymous: parseBooleanMeta(metadata.is_anonymous),
          status: "success",
          paystack_reference: reference,
          mode: "live",
        },
        select: donationSelect,
      });
      await tx.api_campaigns.update({
        where: { id: campaignId },
        data: { raised_amount: { increment: amount } },
      });
      return created;
    });
  } catch (error) {
    if ((error as { code?: string } | null)?.code !== "P2002") throw error;
    const existing = await prisma.api_donations.findUnique({
      where: { paystack_reference: reference },
      select: donationSelect,
    });
    if (!existing) throw error;
    return { ok: true as const, donation: existing };
  }

  dispatchWebhook(developerId, "donation.success", {
    id: donation.id,
    campaign_id: campaignId,
    amount,
    tip_amount: tipAmount,
    total_amount: amount + tipAmount,
    donor_name: donorName,
    donor_email: donorEmail,
    status: "success",
    reference,
    metadata,
  }).catch(console.error);

  return { ok: true as const, donation };
}
