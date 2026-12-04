"use server";

import { getAdminActor } from "@/lib/partners/partner-auth";
import {
  parseCurrencyInput,
  revalidatePartnerViews,
} from "@/lib/partners/partner-utils";
import { prisma } from "@/lib/prisma";
import { onboardPartnerSchema } from "@/lib/schemas/partner-credits.schema";
import type { PartnerActionResult } from "@/types/partner-credit-types";

export async function onboardPartnerAction(
  input: unknown,
): Promise<PartnerActionResult<{ partnerId: string; requestId: string }>> {
  const actor = await getAdminActor();
  if (!actor.ok) return { success: false, error: actor.error };

  const parsed = onboardPartnerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid onboarding fields.",
    };
  }

  const data = parsed.data;
  const amount = parseCurrencyInput(data.creditsToIssue);
  if (amount <= 0) {
    return { success: false, error: "Enter a credit amount greater than ₦0." };
  }
  const maxPerCampaign = data.maxPerCampaign
    ? parseCurrencyInput(data.maxPerCampaign)
    : null;
  const expiresAt = new Date(data.expiresAt);

  const existing = await prisma.partnerAccount.findUnique({
    where: { contactEmail: data.contactEmail },
    select: { id: true },
  });
  if (existing) {
    return {
      success: false,
      error: "A partner with this contact email already exists.",
    };
  }

  const matchedUser = await prisma.user.findUnique({
    where: { email: data.contactEmail },
    select: { id: true, emailVerified: true },
  });
  const verifiedUserId = matchedUser?.emailVerified ? matchedUser.id : null;

  try {
    const created = await prisma.$transaction(async (tx) => {
      const partner = await tx.partnerAccount.create({
        data: {
          name: data.name,
          contactEmail: data.contactEmail,
          userId: verifiedUserId,
          status: "pending_approval",
          creditsIssued: 0,
          creditsUsed: 0,
          expiresAt,
          eligibleCategories: data.eligibleCategories,
          rulesNote: data.rulesNote || null,
          maxPerCampaign,
          employeeMatchingEnabled: data.employeeMatchingEnabled,
          matchingRatio: "1:1",
          reconciliationRef: data.reconciliationRef,
          paymentReconciled: data.paymentReconciled,
          createdById: actor.userId,
        },
        select: { id: true },
      });

      const request = await tx.partnerCreditRequest.create({
        data: {
          partnerId: partner.id,
          kind: "initial_grant",
          amount,
          reconciliationRef: data.reconciliationRef,
          note: data.rulesNote || null,
          status: "pending_approval",
          requestedById: actor.userId,
        },
        select: { id: true },
      });

      await tx.logs.create({
        data: {
          action: `partner-onboard-requested:${partner.id}:${amount}`,
          admin_id: actor.userId,
          created_at: new Date(),
        },
      });

      return { partnerId: partner.id, requestId: request.id };
    });

    revalidatePartnerViews();
    return { success: true, data: created };
  } catch (error: unknown) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? (error as { code?: string }).code
        : undefined;
    if (code === "P2002") {
      return {
        success: false,
        error: "A partner with this contact email already exists.",
      };
    }
    console.error("[PartnerCredits] Onboard error:", error);
    return { success: false, error: "Could not onboard partner." };
  }
}
