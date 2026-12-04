import "server-only";
import crypto from "crypto";
import {
  assertWithinPartnerRules,
  findOpenCause,
  lockPartner,
} from "@/lib/partners/allocation-checks";
import { PartnerDomainError } from "@/lib/partners/partner-utils";
import { prisma } from "@/lib/prisma";
import type { PartnerAllocation } from "@/types/partner-credit-types";

/** Moves partner credit into a campaign; throws PartnerDomainError if refused. */
export function allocatePartnerCredits({
  partnerId,
  actorId,
  causeId,
  amount,
  showAsSupporter,
}: PartnerAllocation) {
  return prisma.$transaction(async (tx) => {
    const lockedPartner = await lockPartner(tx, partnerId);
    const cause = await findOpenCause(tx, causeId);
    await assertWithinPartnerRules(tx, lockedPartner, cause, causeId, amount);

    const updatedRows = await tx.$executeRaw`
        UPDATE "public"."partner_accounts"
        SET "credits_used" = "credits_used" + ${amount}::decimal,
            "status" = CASE
              WHEN ("credits_issued" - ("credits_used" + ${amount}::decimal)) <= 0 THEN 'exhausted'
              ELSE 'active'
            END,
            "updated_at" = NOW()
        WHERE "id" = ${lockedPartner.id}::uuid
          AND "status" IN ('active', 'invited')
          AND ("credits_issued" - "credits_used") >= ${amount}::decimal
      `;

    if (updatedRows !== 1) {
      throw new PartnerDomainError("Insufficient partner credits available.");
    }

    const donation = await tx.donation.create({
      data: {
        causeId,
        userId: lockedPartner.user_id ?? actorId,
        amount,
        name: showAsSupporter ? lockedPartner.name : "Anonymous",
        email: lockedPartner.contact_email,
        message: "Allocated via RefreeG Partner Credits",
        is_anonymous: !showAsSupporter,
        status: "completed",
        payment_provider: "partner_credit",
        paystack_reference: `partner_credit_${crypto.randomUUID()}`,
      },
      select: { id: true },
    });

    await tx.cause.update({
      where: { id: causeId },
      data: { raised: { increment: amount } },
    });

    await tx.partnerCreditTransaction.create({
      data: {
        partnerId: lockedPartner.id,
        type: "allocation",
        amount: -amount,
        causeId,
        causeTitle: cause.title,
        donationId: donation.id,
        showAsSupporter,
        note: showAsSupporter
          ? "Shown as supporter on campaign"
          : "Allocated privately",
        createdById: actorId,
      },
    });
  });
}
