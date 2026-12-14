import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CreateProofUpdateInput } from "@/types/proof-types";

export const proofUpdateAuthorSelect = {
  select: { fullName: true, profilePhoto: true },
} satisfies Prisma.UserDefaultArgs;

/**
 * What anyone may see of a fund-use update. Receipt details, verified amounts
 * and reviewer notes stay between the creator and the reviewers.
 */
export const publicProofUpdateSelect = {
  id: true,
  cause_id: true,
  user_id: true,
  milestone: true,
  description: true,
  media: true,
  status: true,
  created_at: true,
  reviewed_at: true,
  user: proofUpdateAuthorSelect,
} satisfies Prisma.campaign_proof_updatesSelect;

/** Public timeline: approved updates only. */
export function listApprovedProofUpdates(causeId: string) {
  return prisma.campaign_proof_updates.findMany({
    where: { cause_id: causeId, status: "approved" },
    orderBy: { created_at: "desc" },
    select: publicProofUpdateSelect,
  });
}

/**
 * Persists a creator's fund-use update and atomically links/supersedes any
 * matching milestone requirement or `need_info` receipt.
 */
export async function createProofUpdate(input: CreateProofUpdateInput) {
  return prisma.$transaction(async (tx) => {
    const update = await tx.campaign_proof_updates.create({
      data: {
        cause_id: input.causeId,
        user_id: input.userId,
        milestone: input.milestone,
        description: input.description,
        media: input.media,
        status: "pending",
        receipt_title: input.receiptTitle || null,
        vendor: input.vendor || null,
        receipt_date: input.receiptDate ? new Date(input.receiptDate) : null,
        amount: input.amount
          ? Number(String(input.amount).replace(/,/g, ""))
          : null,
        invoice_number: input.invoiceNumber || null,
      },
    });

    // Only replace `need_info` receipts whose milestone matches the submission.
    const awaitingInfo = await tx.campaign_proof_updates.findMany({
      where: {
        cause_id: input.causeId,
        milestone: input.milestone,
        status: "need_info",
      },
      select: { id: true },
    });

    if (awaitingInfo.length > 0) {
      const awaitingIds = awaitingInfo.map((row) => row.id);
      await tx.campaign_proof_updates.updateMany({
        where: { id: { in: awaitingIds } },
        data: { status: "superseded" },
      });
      await tx.campaign_proof_requirements.updateMany({
        where: { submitted_update_id: { in: awaitingIds } },
        data: { submitted_update_id: update.id },
      });
      return update;
    }

    // Only milestone-tagged updates satisfy a pending milestone requirement.
    if (input.milestone !== null) {
      const requirement = await tx.campaign_proof_requirements.findFirst({
        where: {
          cause_id: input.causeId,
          status: "pending",
          milestone: input.milestone,
        },
        orderBy: { crossed_at: "asc" },
        select: { id: true },
      });
      if (requirement) {
        await tx.campaign_proof_requirements.updateMany({
          where: { id: requirement.id, status: "pending" },
          data: { status: "submitted", submitted_update_id: update.id },
        });
      }
    }

    return update;
  });
}
