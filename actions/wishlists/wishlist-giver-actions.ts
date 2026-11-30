"use server";

import { prisma } from "@/lib/prisma";
import { wishlistGiftDonorFilter } from "@/lib/wishlist/giving";
import { wishlistSharePath } from "@/lib/wishlist/payout";
import { toIso } from "@/lib/wishlist/mappers";
import type { WishlistContributor, WishlistGiftSummary } from "@/types";

import {
  buildGiftEntryFromContributionRow,
  contributionRowSelect,
  mapContributionRowsToContributors,
  publicUserSelect,
  requireOwnedWishlist,
  requireSession,
  resolveGiverDisplayName,
  type ContributionRow,
} from "./_shared";

export async function getWishlistGivers(wishlistId: string): Promise<{
  success: boolean;
  error?: string;
  data?: import("@/types").WishlistContributor[];
}> {
  try {
    const wishlist = await prisma.wishlists.findUnique({
      where: { id: wishlistId },
      select: { id: true },
    });
    if (!wishlist) return { success: false, error: "Wishlist not found" };

    const rows = (await prisma.wishlist_contributions.findMany({
      where: { item: { wishlist_id: wishlistId }, status: "completed" },
      orderBy: { created_at: "desc" },
      select: contributionRowSelect,
    })) as unknown as ContributionRow[];

    return { success: true, data: mapContributionRowsToContributors(rows) };
  } catch (error) {
    console.error("Error listing wishlist givers:", error);
    return { success: false, error: "Could not load the givers" };
  }
}

export async function listWishlistGiftsByUsername(
  username: string,
): Promise<import("@/types").WishlistGiftEntry[]> {
  try {
    const owner = await prisma.user.findUnique({
      where: { username },
      select: { id: true, email: true },
    });
    if (!owner) return [];

    const rows = (await prisma.wishlist_contributions.findMany({
      where: wishlistGiftDonorFilter(owner.id, owner.email),
      orderBy: { created_at: "desc" },
      select: {
        id: true,
        amount: true,
        name: true,
        is_anonymous: true,
        created_at: true,
        user_id: true,
        user: { select: publicUserSelect },
        item: {
          select: {
            name: true,
            wishlist: {
              select: {
                title: true,
                slug: true,
                user: { select: { username: true } },
              },
            },
          },
        },
      },
    })) as unknown as (ContributionRow & {
      item: {
        name: string;
        wishlist: {
          title: string;
          slug: string;
          user: { username: string | null };
        };
      } | null;
    })[];

    return rows
      .map(buildGiftEntryFromContributionRow)
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  } catch (error) {
    console.error("Error listing wishlist gifts:", error);
    return [];
  }
}

export async function getWishlistContributors(wishlistId: string): Promise<{
  success: boolean;
  error?: string;
  data?: WishlistContributor[];
}> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  try {
    const wishlist = await requireOwnedWishlist(wishlistId, session.user.id);
    if (!wishlist) return { success: false, error: "Wishlist not found" };

    const rows = (await prisma.wishlist_contributions.findMany({
      where: { item: { wishlist_id: wishlistId } },
      orderBy: { created_at: "desc" },
      select: contributionRowSelect,
    })) as unknown as ContributionRow[];

    return { success: true, data: mapContributionRowsToContributors(rows) };
  } catch (error) {
    console.error("Error loading wishlist contributors:", error);
    return { success: false, error: "Could not load the contributors" };
  }
}

export async function getWishlistGiftByReference(reference: string): Promise<{
  success: boolean;
  error?: string;
  data?: WishlistGiftSummary;
}> {
  try {
    const row = await prisma.wishlist_contributions.findFirst({
      where: { paystack_reference: reference, status: "completed" },
      select: {
        amount: true,
        name: true,
        is_anonymous: true,
        created_at: true,
        user_id: true,
        user: { select: publicUserSelect },
        item: {
          select: {
            name: true,
            wishlist: {
              select: {
                title: true,
                slug: true,
                user: { select: { username: true } },
              },
            },
          },
        },
      },
    });
    if (!row || !row.item) {
      return { success: false, error: "Gift not found" };
    }

    const { name: giverName } = resolveGiverDisplayName({
      is_anonymous: row.is_anonymous,
      user_id: row.user_id,
      name: row.name,
      user: row.user as ContributionRow["user"],
    });

    return {
      success: true,
      data: {
        itemName: row.item.name,
        amount: Number(row.amount),
        giverName,
        wishlistTitle: row.item.wishlist.title,
        sharePath: wishlistSharePath(
          row.item.wishlist.user.username,
          row.item.wishlist.slug,
        ),
        createdAt: toIso(row.created_at),
      },
    };
  } catch (error) {
    console.error("Error loading wishlist gift:", error);
    return { success: false, error: "Could not load the gift" };
  }
}
