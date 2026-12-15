import "server-only";
import { prisma } from "@/lib/prisma";

const COMPLETED = { status: "completed" } as const;

/**
 * Counts distinct donors per cause across completed fiat and crypto donations
 * (deduping signed-in users by userId/user_id and adding guest/anonymous gifts).
 */
export async function countDonorsByCause(
  causeIds: string[],
): Promise<Record<string, number>> {
  if (causeIds.length === 0) return {};

  const [fiatUsers, fiatGuests, cryptoUsers, cryptoGuests] = await Promise.all([
    prisma.donation.groupBy({
      by: ["causeId", "userId"],
      where: { causeId: { in: causeIds }, ...COMPLETED, userId: { not: null } },
    }),
    prisma.donation.groupBy({
      by: ["causeId"],
      _count: { _all: true },
      where: { causeId: { in: causeIds }, ...COMPLETED, userId: null },
    }),
    prisma.crypto_donations.groupBy({
      by: ["cause_id", "user_id"],
      where: {
        cause_id: { in: causeIds },
        ...COMPLETED,
        user_id: { not: null },
      },
    }),
    prisma.crypto_donations.groupBy({
      by: ["cause_id"],
      _count: { _all: true },
      where: { cause_id: { in: causeIds }, ...COMPLETED, user_id: null },
    }),
  ]);

  const userSets = new Map<string, Set<string>>();
  const addUser = (causeId: string, userId: string | null) => {
    if (!userId) return;
    let set = userSets.get(causeId);
    if (!set) {
      set = new Set<string>();
      userSets.set(causeId, set);
    }
    set.add(userId);
  };

  for (const row of fiatUsers) addUser(row.causeId, row.userId);
  for (const row of cryptoUsers) addUser(row.cause_id, row.user_id);

  const counts: Record<string, number> = {};
  for (const id of causeIds) {
    counts[id] = userSets.get(id)?.size ?? 0;
  }
  for (const row of fiatGuests) {
    counts[row.causeId] = (counts[row.causeId] ?? 0) + row._count._all;
  }
  for (const row of cryptoGuests) {
    counts[row.cause_id] = (counts[row.cause_id] ?? 0) + row._count._all;
  }

  return counts;
}
