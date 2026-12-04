import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { OpenProofRequirement } from "@/types/proof-types";

/**
 * Open milestone requirements across one creator's causes, most urgent first.
 * Not a server action: callers pass the signed-in user's own id.
 */
export const listOpenProofRequirements = cache((userId: string) =>
  prisma.campaign_proof_requirements.findMany({
    where: { status: { in: ["pending", "submitted"] }, cause: { userId } },
    select: {
      cause_id: true,
      milestone: true,
      status: true,
      deadline: true,
      cause: { select: { title: true, compliance_paused: true } },
    },
    orderBy: [{ deadline: "asc" }, { milestone: "asc" }],
  }),
);

export function pendingMilestonesFor(
  requirements: OpenProofRequirement[],
  causeId: string,
) {
  return requirements
    .filter((r) => r.cause_id === causeId && r.status === "pending")
    .map((r) => r.milestone);
}
