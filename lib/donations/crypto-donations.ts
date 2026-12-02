import "server-only";
import { prisma } from "@/lib/prisma";
import { resolvePublicDisplayName } from "@/lib/users/display-name";
import type { Donation } from "@/types/donation-types";

const completed = { status: "completed" } as const;

const donorSelect = {
  displayName: true,
  fullName: true,
  username: true,
  donationPreference: true,
} as const;

export async function listCryptoDonationsForCause(
  causeId: string,
  take?: number,
): Promise<Donation[]> {
  const rows = await prisma.crypto_donations.findMany({
    where: { cause_id: causeId, ...completed },
    select: {
      id: true,
      cause_id: true,
      user_id: true,
      amount_in_naira: true,
      created_at: true,
      user: { select: donorSelect },
    },
    orderBy: { created_at: "desc" },
    take,
  });
  return rows.map((row) => {
    const anonymous = !row.user || row.user.donationPreference === "anonymous";
    return {
      id: row.id,
      cause_id: row.cause_id,
      user_id: row.user_id,
      amount: Number(row.amount_in_naira),
      name: anonymous ? "Anonymous" : resolvePublicDisplayName(row.user),
      email: "",
      message: null,
      is_anonymous: anonymous,
      status: "completed",
      receipt_url: null,
      created_at: (row.created_at ?? new Date(0)).toISOString(),
    };
  });
}

export function listCryptoDonationsForUser(
  userId: string,
  since?: Date,
  take?: number,
) {
  return prisma.crypto_donations.findMany({
    where: {
      user_id: userId,
      ...completed,
      ...(since ? { created_at: { gte: since } } : {}),
    },
    select: {
      id: true,
      cause_id: true,
      amount_in_naira: true,
      created_at: true,
      user: { select: donorSelect },
      cause: {
        select: {
          id: true,
          title: true,
          slug: true,
          image: true,
          category: true,
          status: true,
          user: { select: { fullName: true } },
        },
      },
    },
    orderBy: { created_at: "desc" },
    ...(take ? { take } : {}),
  });
}

export async function cryptoGivingSummary(userId: string, since?: Date) {
  const agg = await prisma.crypto_donations.aggregate({
    where: {
      user_id: userId,
      ...completed,
      ...(since ? { created_at: { gte: since } } : {}),
    },
    _sum: { amount_in_naira: true },
    _count: { _all: true },
  });
  return {
    count: agg._count._all,
    amount: Number(agg._sum.amount_in_naira || 0),
  };
}

export async function cryptoRaisedByCause(causeIds: string[]) {
  if (causeIds.length === 0) return {};
  const grouped = await prisma.crypto_donations.groupBy({
    by: ["cause_id"],
    _sum: { amount_in_naira: true },
    _count: { _all: true },
    where: { cause_id: { in: causeIds }, ...completed },
  });
  return Object.fromEntries(
    grouped.map((g) => [
      g.cause_id,
      { amount: Number(g._sum.amount_in_naira || 0), count: g._count._all },
    ]),
  ) as Record<string, { amount: number; count: number }>;
}

export async function cryptoDonorIds(causeIds: string[]) {
  if (causeIds.length === 0) return [];
  const grouped = await prisma.crypto_donations.groupBy({
    by: ["user_id"],
    where: { cause_id: { in: causeIds }, user_id: { not: null }, ...completed },
  });
  return grouped.flatMap((g) => (g.user_id ? [g.user_id] : []));
}

export function listCryptoAmounts(causeIds: string[], since: Date) {
  return prisma.crypto_donations.findMany({
    where: {
      cause_id: { in: causeIds },
      ...completed,
      created_at: { gte: since },
    },
    select: { amount_in_naira: true, created_at: true, user_id: true },
    orderBy: { created_at: "asc" },
  });
}

export async function cryptoGivingTotals(userId: string) {
  const grouped = await prisma.crypto_donations.groupBy({
    by: ["cause_id"],
    _sum: { amount_in_naira: true },
    where: { user_id: userId, ...completed },
  });
  return {
    amount: grouped.reduce(
      (total, g) => total + Number(g._sum.amount_in_naira || 0),
      0,
    ),
    causeIds: grouped.map((g) => g.cause_id),
  };
}

export async function cryptoPlatformTotals(since: Date) {
  const grouped = await prisma.crypto_donations.groupBy({
    by: ["cause_id"],
    _sum: { amount_in_naira: true },
    where: { ...completed, created_at: { gte: since } },
  });
  return {
    amount: grouped.reduce(
      (total, g) => total + Number(g._sum.amount_in_naira || 0),
      0,
    ),
    causeIds: grouped.map((g) => g.cause_id),
  };
}
