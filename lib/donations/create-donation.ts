import "server-only";
import { syncMilestoneRequirementsSafely } from "@/lib/causes/proof-milestones";
import { runDonationEffects } from "@/lib/donations/donation-effects";
import { mapDonation } from "@/lib/donations/map-donation";
import { prisma } from "@/lib/prisma";
import { resolvePublicDisplayName } from "@/lib/users/display-name";
import type { Donation, DonationFormData, PaymentProviderType } from "@/types";

/** A signed-in donor's saved preference wins over what the form said. */
async function resolveDonorIdentity(
  userId: string | null,
  donationData: DonationFormData,
) {
  const requested =
    String(donationData.isAnonymous).toLocaleLowerCase() === "true";
  const profile = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: {
          displayName: true,
          fullName: true,
          username: true,
          donationPreference: true,
        },
      })
    : null;

  const isAnonymous = requested || profile?.donationPreference === "anonymous";
  const name =
    profile && !isAnonymous
      ? resolvePublicDisplayName(profile, donationData.name || "Supporter")
      : donationData.name;

  return { isAnonymous, name };
}

const findByReference = (reference: string) =>
  prisma.donation.findFirst({ where: { paystack_reference: reference } });

/**
 * Records money a payment provider has already confirmed. Server-only on
 * purpose: it trusts its arguments, so callers must verify the charge first.
 */
export async function createDonation(
  causeId: string,
  userId: string | null,
  donationData: DonationFormData,
  tipAmount: number = 0,
  paystackReference?: string | null,
  paymentProvider: PaymentProviderType = "paystack",
  referrerCode?: string | null,
): Promise<Donation> {
  const amount = Number.parseFloat(String(donationData.amount));
  const donor = await resolveDonorIdentity(userId, donationData);

  let donation;
  try {
    if (paystackReference) {
      const existing = await findByReference(paystackReference);
      if (existing) return mapDonation(existing);
    }

    donation = await prisma.$transaction(async (tx) => {
      const created = await tx.donation.create({
        data: {
          causeId,
          ...(userId ? { userId } : {}),
          ...(paystackReference
            ? { paystack_reference: paystackReference }
            : {}),
          payment_provider: paymentProvider,
          amount,
          tip_amount: tipAmount > 0 ? tipAmount : donationData.tip_amount || 0,
          name: donor.isAnonymous ? "Anonymous" : donor.name,
          email: donationData.email,
          message: donationData.message || null,
          is_anonymous: donor.isAnonymous,
          status: "completed",
        },
      });

      await tx.cause.update({
        where: { id: causeId },
        data: { raised: { increment: amount } },
      });

      return created;
    });
  } catch (error) {
    // Two webhooks for one charge: the loser returns the winner's row.
    const code = (error as { code?: string } | null)?.code;
    if (code === "P2002" && paystackReference) {
      const existing = await findByReference(paystackReference);
      if (existing) return mapDonation(existing);
    }
    console.error("Error creating donation:", error);
    throw error;
  }

  await syncMilestoneRequirementsSafely(causeId);
  await runDonationEffects({
    donation,
    causeId,
    userId,
    amount,
    donorName: donor.name,
    donorEmail: donationData.email,
    donorMessage: donationData.message,
    isAnonymous: donor.isAnonymous,
    reference: paystackReference,
    referrerCode,
  });

  return mapDonation(donation);
}
