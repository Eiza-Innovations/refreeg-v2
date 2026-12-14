import "server-only";
import {
  listCryptoDonationsForCause,
  listCryptoDonationsForUser,
} from "@/lib/donations/crypto-donations";
import { mapDonationWithCause } from "@/lib/donations/map-donation";
import { prisma } from "@/lib/prisma";
import { resolvePublicDisplayName } from "@/lib/users/display-name";
import type { Donor } from "@/types/campaign-view-types";
import type { DonationWithCause } from "@/types/donation-types";

const RECENT_DAYS = 30;

/** The public supporter list: it reaches the browser, so no contact details. */
export async function listDonationsForCause(causeId: string): Promise<Donor[]> {
  const [rows, crypto] = await Promise.all([
    prisma.donation.findMany({
      where: { causeId, status: "completed" },
      select: {
        id: true,
        name: true,
        amount: true,
        createdAt: true,
        is_anonymous: true,
        user: {
          select: {
            displayName: true,
            fullName: true,
            username: true,
            donationPreference: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    listCryptoDonationsForCause(causeId),
  ]);

  const fiat = rows.map((row) => {
    const anonymous =
      row.is_anonymous || row.user?.donationPreference === "anonymous";
    const publicName = row.user
      ? resolvePublicDisplayName(row.user, row.name || "Supporter")
      : row.name;
    return {
      id: row.id,
      name: anonymous ? "Anonymous" : publicName,
      amount: Number(row.amount),
      created_at: row.createdAt?.toISOString() ?? "",
    };
  });

  return [
    ...fiat,
    ...crypto.map(({ id, name, amount, created_at }) => ({
      id,
      name,
      amount,
      created_at,
    })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

type CryptoGiftRow = Awaited<
  ReturnType<typeof listCryptoDonationsForUser>
>[number];

function mapCryptoWithCause(
  userId: string,
  row: CryptoGiftRow,
): DonationWithCause {
  const anonymous = row.user?.donationPreference === "anonymous";
  return {
    id: row.id,
    cause_id: row.cause_id,
    user_id: userId,
    amount: Number(row.amount_in_naira),
    name: anonymous ? "Anonymous" : resolvePublicDisplayName(row.user),
    email: "",
    message: null,
    is_anonymous: anonymous,
    status: "completed",
    receipt_url: null,
    created_at: (row.created_at ?? new Date(0)).toISOString(),
    cause: {
      title: row.cause.title,
      category: row.cause.category,
      status: row.cause.status ?? null,
      slug: row.cause.slug,
    },
  };
}

export async function listUserDonations(
  userId: string,
  timeframe: "all" | "recent" = "all",
): Promise<DonationWithCause[]> {
  let since: Date | undefined;
  if (timeframe === "recent") {
    since = new Date();
    since.setDate(since.getDate() - RECENT_DAYS);
  }

  const [rows, crypto] = await Promise.all([
    prisma.donation.findMany({
      where: { userId, ...(since ? { createdAt: { gte: since } } : {}) },
      include: {
        cause: {
          select: { title: true, category: true, status: true, slug: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    listCryptoDonationsForUser(userId, since),
  ]);

  return [
    ...rows.map(mapDonationWithCause),
    ...crypto.map((row) => mapCryptoWithCause(userId, row)),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
}
