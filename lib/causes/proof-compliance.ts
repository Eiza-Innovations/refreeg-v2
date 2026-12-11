import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { OpenProofRequirement } from "@/types/proof-types";

/**
 * Open milestone requirements across one creator's causes, most urgent first.
 * Not a server action: callers pass the signed-in user's own id.
 */
export const listOpenProofRequirements = cache(
  async (userId: string): Promise<OpenProofRequirement[]> => {
    const requirements = await prisma.campaign_proof_requirements.findMany({
      where: { status: { in: ["pending", "submitted"] }, cause: { userId } },
      select: {
        cause_id: true,
        milestone: true,
        status: true,
        deadline: true,
        submitted_update_id: true,
        cause: { select: { title: true, compliance_paused: true } },
      },
      orderBy: [{ deadline: "asc" }, { milestone: "asc" }],
    });

    const submittedIds = requirements
      .map((r) => r.submitted_update_id)
      .filter((id): id is string => Boolean(id));

    const needInfoById = new Map<
      string,
      { reason: string | null; message: string | null }
    >();

    if (submittedIds.length > 0 && prisma.campaign_proof_updates?.findMany) {
      const updates = await prisma.campaign_proof_updates.findMany({
        where: { id: { in: submittedIds }, status: "need_info" },
        select: {
          id: true,
          info_request_reason: true,
          info_request_message: true,
        },
      });
      for (const u of updates) {
        needInfoById.set(u.id, {
          reason: u.info_request_reason,
          message: u.info_request_message,
        });
      }
    }

    return requirements.map(({ submitted_update_id, ...rest }) => ({
      ...rest,
      needInfo: submitted_update_id
        ? (needInfoById.get(submitted_update_id) ?? null)
        : null,
    }));
  },
);

export function pendingMilestonesFor(
  requirements: OpenProofRequirement[],
  causeId: string,
) {
  return requirements
    .filter(
      (r) =>
        r.cause_id === causeId &&
        (r.status === "pending" || Boolean(r.needInfo)),
    )
    .map((r) => r.milestone);
}
