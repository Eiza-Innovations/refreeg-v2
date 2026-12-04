"use server";

import { getAdminActor } from "@/lib/partners/partner-auth";
import {
  parseCurrencyInput,
  revalidatePartnerViews,
  toNum,
  uuidSchema,
} from "@/lib/partners/partner-utils";
import { prisma } from "@/lib/prisma";
import { managePartnerSchema } from "@/lib/schemas/partner-credits.schema";
import type { PartnerActionResult } from "@/types/partner-credit-types";

export async function updatePartnerAccountAction(
  partnerId: string,
  input: unknown,
): Promise<PartnerActionResult> {
  const actor = await getAdminActor();
  if (!actor.ok) return { success: false, error: actor.error };
  if (!uuidSchema.safeParse(partnerId).success) {
    return { success: false, error: "Invalid partner ID." };
  }

  const parsed = managePartnerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid partner settings.",
    };
  }

  const partner = await prisma.partnerAccount.findUnique({
    where: { id: partnerId },
    select: { id: true, status: true, creditsIssued: true, creditsUsed: true },
  });
  if (!partner) {
    return { success: false, error: "Partner not found." };
  }
  if (partner.status === "pending_approval" || partner.status === "rejected") {
    return {
      success: false,
      error: "Approve this partner onboarding request before editing it.",
    };
  }

  const data = parsed.data;
  const maxPerCampaign = data.maxPerCampaign
    ? parseCurrencyInput(data.maxPerCampaign)
    : null;
  const topUpAmount = data.topUpAmount
    ? parseCurrencyInput(data.topUpAmount)
    : 0;
  const available = toNum(partner.creditsIssued) - toNum(partner.creditsUsed);
  const nextStatus =
    data.status === "suspended"
      ? "suspended"
      : partner.status === "invited"
        ? "invited"
        : available <= 0
          ? "exhausted"
          : "active";

  try {
    await prisma.$transaction(async (tx) => {
      await tx.partnerAccount.update({
        where: { id: partnerId },
        data: {
          expiresAt: new Date(data.expiresAt),
          eligibleCategories: data.eligibleCategories,
          rulesNote: data.rulesNote || null,
          maxPerCampaign,
          employeeMatchingEnabled: data.employeeMatchingEnabled,
          status: nextStatus,
        },
      });

      if (topUpAmount > 0) {
        await tx.partnerCreditRequest.create({
          data: {
            partnerId,
            kind: "top_up",
            amount: topUpAmount,
            reconciliationRef: data.topUpRef || null,
            note: "Admin top up request",
            status: "pending_approval",
            requestedById: actor.userId,
          },
        });
      }

      await tx.logs.create({
        data: {
          action: `partner-updated:${partnerId}`,
          admin_id: actor.userId,
          created_at: new Date(),
        },
      });
    });
  } catch (error) {
    console.error("[PartnerCredits] Update partner error:", error);
    return { success: false, error: "Could not update partner settings." };
  }

  revalidatePartnerViews();
  return { success: true };
}
