import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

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
