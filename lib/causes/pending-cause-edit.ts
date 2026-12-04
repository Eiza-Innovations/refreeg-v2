import { prisma } from "@/lib/prisma";
import type { CauseEditTransaction } from "@/types/cause-edit-types";

const pendingEditQuery = (causeId: string) => ({
  where: { original_cause_id: causeId, status: "pending" },
  select: { id: true },
});

export async function hasPendingCauseEdit(causeId: string) {
  return Boolean(await prisma.cause_edits.findFirst(pendingEditQuery(causeId)));
}

/**
 * Runs `create` only while the cause has no pending edit, or returns null.
 * Concurrent requests for one cause queue on the lock, so only one wins.
 */
export function createIfNoPendingEdit<T>(
  causeId: string,
  create: (tx: CauseEditTransaction) => Promise<T>,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`cause-edit:${causeId}`}, 0))::text`;
    const pending = await tx.cause_edits.findFirst(pendingEditQuery(causeId));
    return pending ? null : create(tx as CauseEditTransaction);
  });
}
