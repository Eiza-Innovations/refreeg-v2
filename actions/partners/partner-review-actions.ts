"use server";

import { getAdminActor } from "@/lib/partners/partner-auth";
import {
  revalidatePartnerViews,
  toNum,
  uuidSchema,
} from "@/lib/partners/partner-utils";
import {
  approveCreditRequest,
  rejectCreditRequest,
} from "@/lib/partners/review-credit-request";
import { prisma } from "@/lib/prisma";
import { rejectPartnerRequestSchema } from "@/lib/schemas/partner-credits.schema";
import { sendPartnerCreditsIssuedEmail } from "@/services/mail";
import type {
  PartnerActionResult,
  PartnerCreditRequestKind,
} from "@/types/partner-credit-types";

export async function approvePartnerCreditRequestAction(
  requestId: string,
): Promise<PartnerActionResult> {
  const actor = await getAdminActor();
  if (!actor.ok) return { success: false, error: actor.error };
  if (!uuidSchema.safeParse(requestId).success) {
    return { success: false, error: "Invalid credit request ID." };
  }

  const request = await prisma.partnerCreditRequest.findUnique({
    where: { id: requestId },
    include: { partner: true },
  });
  if (!request) {
    return { success: false, error: "Credit request not found." };
  }
  if (request.status !== "pending_approval") {
    return {
      success: false,
      error: "This credit request has already been reviewed.",
    };
  }
  if (request.requestedById === actor.userId) {
    return {
      success: false,
      error: "A second admin must approve this credit request.",
    };
  }

  const amount = toNum(request.amount);
  let verifiedUserId = request.partner.userId;
  if (!verifiedUserId) {
    const existingUser = await prisma.user.findUnique({
      where: { email: request.partner.contactEmail },
      select: { id: true, emailVerified: true },
    });
    verifiedUserId = existingUser?.emailVerified ? existingUser.id : null;
  }

  try {
    const outcome = await approveCreditRequest(
      request,
      actor.userId,
      verifiedUserId,
    );

    if (outcome.conflict) {
      return {
        success: false,
        error: "This credit request has already been reviewed.",
      };
    }
  } catch (error) {
    console.error("[PartnerCredits] Approve error:", error);
    return { success: false, error: "Could not approve credit request." };
  }

  sendPartnerCreditsIssuedEmail({
    to: request.partner.contactEmail,
    partnerName: request.partner.name,
    amount,
    expiresAt: request.partner.expiresAt,
    kind: request.kind as PartnerCreditRequestKind,
  }).catch((err) =>
    console.error("[PartnerCredits] Invite email failed:", err),
  );

  revalidatePartnerViews();
  return { success: true };
}

export async function rejectPartnerCreditRequestAction(
  requestId: string,
  reason?: string,
): Promise<PartnerActionResult> {
  const actor = await getAdminActor();
  if (!actor.ok) return { success: false, error: actor.error };
  if (!uuidSchema.safeParse(requestId).success) {
    return { success: false, error: "Invalid credit request ID." };
  }

  const parsedReason = rejectPartnerRequestSchema.safeParse({
    reason: reason ?? "",
  });
  if (!parsedReason.success) {
    return {
      success: false,
      error:
        parsedReason.error.issues[0]?.message || "Invalid rejection reason.",
    };
  }

  const request = await prisma.partnerCreditRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      partnerId: true,
      kind: true,
      status: true,
      requestedById: true,
    },
  });
  if (!request) {
    return { success: false, error: "Credit request not found." };
  }
  if (request.status !== "pending_approval") {
    return {
      success: false,
      error: "This credit request has already been reviewed.",
    };
  }
  if (request.requestedById === actor.userId) {
    return {
      success: false,
      error: "A second admin must review this credit request.",
    };
  }

  const trimmedReason = parsedReason.data.reason || "Rejected by admin";

  try {
    const updated = await rejectCreditRequest(
      request,
      actor.userId,
      trimmedReason,
    );

    if (!updated) {
      return {
        success: false,
        error: "This credit request has already been reviewed.",
      };
    }
  } catch (error) {
    console.error("[PartnerCredits] Reject error:", error);
    return { success: false, error: "Could not reject credit request." };
  }

  revalidatePartnerViews();
  return { success: true };
}
