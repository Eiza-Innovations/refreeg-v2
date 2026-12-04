import "server-only";
import type { PartnerAccount, PartnerCreditRequest } from "@prisma/client";
import { toNum } from "@/lib/partners/partner-utils";
import { prisma } from "@/lib/prisma";

/** Claims the pending request first, so two admins cannot both approve it. */
export function approveCreditRequest(
  request: PartnerCreditRequest & { partner: PartnerAccount },
  adminId: string,
  verifiedUserId: string | null,
) {
  const now = new Date();
  const amount = toNum(request.amount);

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.partnerCreditRequest.updateMany({
      where: { id: request.id, status: "pending_approval" },
      data: {
        status: "approved",
        reviewedById: adminId,
        reviewedAt: now,
      },
    });
    if (claimed.count !== 1) {
      return { conflict: true as const };
    }

    const nextStatus =
      request.kind === "initial_grant"
        ? verifiedUserId
          ? "active"
          : "invited"
        : request.partner.status === "exhausted"
          ? "active"
          : request.partner.status;

    await tx.partnerAccount.update({
      where: { id: request.partnerId },
      data: {
        userId: verifiedUserId,
        creditsIssued: { increment: amount },
        status: nextStatus,
        ...(request.kind === "initial_grant"
          ? {
              approvedById: adminId,
              approvedAt: now,
              partnerSince: now,
            }
          : {}),
      },
    });

    await tx.partnerCreditTransaction.create({
      data: {
        partnerId: request.partnerId,
        type: request.kind,
        amount,
        note:
          request.kind === "initial_grant"
            ? `Initial grant approved (${request.reconciliationRef || "reconciled"})`
            : `Top up approved (${request.reconciliationRef || "manual"})`,
        createdById: adminId,
      },
    });

    await tx.logs.create({
      data: {
        action: `partner-credits-approved:${request.partnerId}:${amount}`,
        admin_id: adminId,
        created_at: now,
      },
    });

    return { conflict: false as const };
  });
}

export function rejectCreditRequest(
  request: Pick<PartnerCreditRequest, "id" | "partnerId" | "kind">,
  adminId: string,
  reason: string,
) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.partnerCreditRequest.updateMany({
      where: { id: request.id, status: "pending_approval" },
      data: {
        status: "rejected",
        reviewedById: adminId,
        reviewedAt: now,
        rejectionReason: reason,
      },
    });
    if (claimed.count !== 1) return false;

    if (request.kind === "initial_grant") {
      await tx.partnerAccount.update({
        where: { id: request.partnerId },
        data: {
          status: "rejected",
          rejectionReason: reason,
        },
      });
    }

    await tx.logs.create({
      data: {
        action: `partner-credits-rejected:${request.partnerId}`,
        admin_id: adminId,
        created_at: now,
      },
    });
    return true;
  });
}
