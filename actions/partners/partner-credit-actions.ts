"use server";

import { syncMilestoneRequirementsSafely } from "@/lib/causes/proof-milestones";
import { allocatePartnerCredits } from "@/lib/partners/allocate-credits";
import { resolvePartnerForUser } from "@/lib/partners/partner-account";
import { getAuthenticatedUser } from "@/lib/partners/partner-auth";
import {
  parseCurrencyInput,
  PartnerDomainError,
  revalidatePartnerViews,
} from "@/lib/partners/partner-utils";
import { prisma } from "@/lib/prisma";
import {
  allocateCreditsSchema,
  requestTopUpSchema,
} from "@/lib/schemas/partner-credits.schema";
import type { PartnerActionResult } from "@/types/partner-credit-types";

export async function allocatePartnerCreditsAction(
  input: unknown,
): Promise<PartnerActionResult> {
  const actor = await getAuthenticatedUser();
  if (!actor.ok) return { success: false, error: actor.error };

  const parsed = allocateCreditsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid allocation input.",
    };
  }

  const partner = await resolvePartnerForUser(actor.userId, actor.email);
  if (!partner) {
    return { success: false, error: "Partner account not found." };
  }

  const amount = parseCurrencyInput(parsed.data.amount);
  if (amount <= 0) {
    return { success: false, error: "Enter a credit amount greater than ₦0." };
  }
  const { causeId, showAsSupporter } = parsed.data;

  try {
    await allocatePartnerCredits({
      partnerId: partner.id,
      actorId: actor.userId,
      causeId,
      amount,
      showAsSupporter,
    });
  } catch (err) {
    if (err instanceof PartnerDomainError) {
      return { success: false, error: err.message };
    }
    console.error("[PartnerCredits] Allocation error:", err);
    return { success: false, error: "Could not allocate credits." };
  }

  await syncMilestoneRequirementsSafely(causeId);
  revalidatePartnerViews(causeId);
  return { success: true };
}

export async function requestPartnerTopUpAction(
  input: unknown,
): Promise<PartnerActionResult> {
  const actor = await getAuthenticatedUser();
  if (!actor.ok) return { success: false, error: actor.error };

  const parsed = requestTopUpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid top up request.",
    };
  }

  const partner = await resolvePartnerForUser(actor.userId, actor.email);
  if (!partner) {
    return { success: false, error: "Partner account not found." };
  }
  if (partner.status === "suspended") {
    return {
      success: false,
      error: "Suspended partner accounts cannot request top ups.",
    };
  }

  const amount = parseCurrencyInput(parsed.data.amount);
  if (amount <= 0) {
    return { success: false, error: "Enter a credit amount greater than ₦0." };
  }

  try {
    await prisma.partnerCreditRequest.create({
      data: {
        partnerId: partner.id,
        kind: "top_up",
        amount,
        reconciliationRef: parsed.data.reconciliationRef || null,
        note: parsed.data.note || "Partner top up request",
        status: "pending_approval",
        requestedById: actor.userId,
      },
    });
  } catch (error) {
    console.error("[PartnerCredits] Request top up error:", error);
    return { success: false, error: "Could not submit top up request." };
  }

  revalidatePartnerViews();
  return { success: true };
}
