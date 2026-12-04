import "server-only";
import {
  categoryTokensFor,
  PartnerDomainError,
  toNum,
} from "@/lib/partners/partner-utils";
import type { DbTransaction as Transaction } from "@/types/db-types";
import type { LockedPartnerRow } from "@/types/partner-credit-types";

/** Locks the partner row so concurrent allocations queue behind each other. */
export async function lockPartner(tx: Transaction, partnerId: string) {
  const lockedRows = await tx.$queryRaw<LockedPartnerRow[]>`
        SELECT "id", "name", "contact_email", "user_id", "status", "eligible_categories", "max_per_campaign"
        FROM "public"."partner_accounts"
        WHERE "id" = ${partnerId}::uuid
        FOR UPDATE
      `;
  const lockedPartner = lockedRows[0];
  if (!lockedPartner) {
    throw new PartnerDomainError("Partner account not found.");
  }
  if (lockedPartner.status === "suspended") {
    throw new PartnerDomainError(
      "This partner account is suspended. Contact RefreeG support.",
    );
  }

  return lockedPartner;
}

export async function findOpenCause(tx: Transaction, causeId: string) {
  const cause = await tx.cause.findUnique({
    where: { id: causeId },
    select: {
      id: true,
      title: true,
      category: true,
      status: true,
      paused: true,
      compliance_paused: true,
    },
  });
  if (!cause) {
    throw new PartnerDomainError("Campaign not found.");
  }
  if (cause.status !== "approved" || cause.paused || cause.compliance_paused) {
    throw new PartnerDomainError(
      "This campaign is not open for credit allocations.",
    );
  }

  return cause;
}

export async function assertWithinPartnerRules(
  tx: Transaction,
  lockedPartner: LockedPartnerRow,
  cause: { category: string },
  causeId: string,
  amount: number,
) {
  if (lockedPartner.eligible_categories.length > 0) {
    const allowedTokens = categoryTokensFor(lockedPartner.eligible_categories);
    if (!allowedTokens.has(cause.category.trim().toLowerCase())) {
      throw new PartnerDomainError(
        "This campaign is outside your eligible cause categories.",
      );
    }
  }

  if (lockedPartner.max_per_campaign != null) {
    const maxPerCampaign = toNum(lockedPartner.max_per_campaign);
    const priorAgg = await tx.partnerCreditTransaction.aggregate({
      where: {
        partnerId: lockedPartner.id,
        causeId,
        type: { in: ["allocation", "employee_match"] },
      },
      _sum: { amount: true },
    });
    const priorUsedOnCause = Math.abs(toNum(priorAgg._sum.amount));
    if (priorUsedOnCause + amount > maxPerCampaign) {
      const remainingForCause = Math.max(0, maxPerCampaign - priorUsedOnCause);
      throw new PartnerDomainError(
        `Exceeds your ₦${maxPerCampaign.toLocaleString("en-NG")} per-campaign limit (₦${remainingForCause.toLocaleString("en-NG")} left for this campaign).`,
      );
    }
  }
}
