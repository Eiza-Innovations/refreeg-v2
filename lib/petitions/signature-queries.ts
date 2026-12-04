// Server only: these take any ID, so they must not become server actions.
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import type { PublicSignature } from "@/types";

export async function checkUserSignature(
  petitionId: string,
  userId: string,
): Promise<boolean> {
  const existing = await prisma.signatures.findFirst({
    where: { petition_id: petitionId, user_id: userId },
    select: { id: true },
  });

  return !!existing;
}

/**
 * List signatures for a petition
 * @param petitionId - The ID of the petition to list signatures for
 */
export async function listSignaturesForPetition(
  petitionId: string,
): Promise<PublicSignature[]> {
  if (!isUuid(petitionId)) return [];

  // These rows feed the public petition page: no email or receipt.
  const data = await prisma.signatures.findMany({
    where: { petition_id: petitionId },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      user_id: true,
      amount: true,
      name: true,
      message: true,
      is_anonymous: true,
      created_at: true,
    },
  });

  return data.map((sig) => ({
    ...sig,
    amount: Number(sig.amount),
    created_at: sig.created_at.toISOString(),
  }));
}

export async function getPetitionSignatureTotals(
  petitionIds: string[],
): Promise<Record<string, { signerCount: number; totalAmount: number }>> {
  const totals: Record<string, { signerCount: number; totalAmount: number }> =
    {};
  if (petitionIds.length === 0) return totals;

  const grouped = await prisma.signatures.groupBy({
    by: ["petition_id"],
    _count: { petition_id: true },
    _sum: { amount: true },
    where: { petition_id: { in: petitionIds } },
  });

  for (const row of grouped) {
    totals[row.petition_id] = {
      signerCount: row._count.petition_id,
      totalAmount: Number(row._sum.amount || 0),
    };
  }
  return totals;
}
