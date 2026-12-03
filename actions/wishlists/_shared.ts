import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { resolvePublicDisplayName } from "@/lib/users/display-name";
import { wishlistSharePath } from "@/lib/wishlist/payout";
import { pickPreviewImages, toIso } from "@/lib/wishlist/mappers";
import { sortWishlistItemsByProgress } from "@/lib/wishlist/remaining";
import type { WishlistContributor, WishlistItem } from "@/types";

export const publicUserSelect = {
  displayName: true,
  fullName: true,
  username: true,
  donationPreference: true,
} as const;

export type ItemActionResult = {
  success: boolean;
  error?: string;
  data?: WishlistItem;
};

export function isSlugTakenForUser(userId: string, slug: string) {
  return prisma.wishlists
    .findFirst({ where: { user_id: userId, slug }, select: { id: true } })
    .then((row) => row !== null);
}

export async function requireOwnedWishlist(wishlistId: string, userId: string) {
  const wishlist = await prisma.wishlists.findUnique({
    where: { id: wishlistId },
    select: {
      id: true,
      user_id: true,
      status: true,
      slug: true,
      title: true,
      user: { select: { username: true } },
    },
  });
  if (!wishlist || wishlist.user_id !== userId) return null;
  return wishlist;
}

export async function requireOwnedItem(itemId: string, userId: string) {
  const item = await prisma.wishlist_items.findUnique({
    where: { id: itemId },
    include: {
      wishlist: {
        select: {
          user_id: true,
          slug: true,
          user: { select: { username: true } },
        },
      },
      _count: { select: { contributions: true } },
    },
  });
  if (!item || item.wishlist.user_id !== userId) return null;
  return item;
}

export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return session;
}

export const contributionRowSelect = {
  id: true,
  amount: true,
  name: true,
  message: true,
  is_anonymous: true,
  created_at: true,
  user_id: true,
  user: { select: publicUserSelect },
  item: { select: { name: true } },
} as const;

export interface ContributionRow {
  id: string;
  amount: unknown;
  name: string | null;
  message: string | null;
  is_anonymous: boolean | null;
  created_at: Date | string | null;
  user_id: string | null;
  user: {
    displayName: string | null;
    fullName: string | null;
    username: string | null;
    donationPreference: string | null;
  } | null;
  item: { name: string } | null;
}

export function resolveGiverDisplayName(row: {
  is_anonymous: boolean | null;
  user_id: string | null;
  name: string | null;
  user: {
    displayName: string | null;
    fullName: string | null;
    username: string | null;
    donationPreference: string | null;
  } | null;
}): { isAnonymous: boolean; name: string } {
  const isAnonymous =
    Boolean(row.is_anonymous) || row.user?.donationPreference === "anonymous";
  const name = isAnonymous
    ? "Anonymous"
    : row.user_id && row.user
      ? resolvePublicDisplayName(row.user, row.name || "A giver")
      : row.name || "A giver";
  return { isAnonymous, name };
}

export function mapContributionRowsToContributors(
  rows: ContributionRow[],
): WishlistContributor[] {
  return rows.flatMap((row) => {
    if (!row.item) return [];
    const { isAnonymous, name } = resolveGiverDisplayName(row);
    return [
      {
        id: row.id,
        itemName: row.item.name,
        amount: Number(row.amount),
        name,
        message: row.message,
        isAnonymous,
        createdAt: toIso(row.created_at),
      },
    ];
  });
}

export function buildPublicWishlistSummary(w: {
  id: string;
  title: string;
  slug: string;
  created_at: Date | string | null;
  items: {
    price: unknown;
    contributed: unknown;
    funded_at: Date | string | null;
    image_url: string | null;
    funding_target?: unknown;
    commission_amount?: unknown;
    net_allocated?: unknown;
  }[];
}) {
  const sortedItems = sortWishlistItemsByProgress(w.items);
  const itemEffectiveTarget = (i: (typeof w.items)[number]) => {
    const t = i.funding_target != null ? Number(i.funding_target) : NaN;
    return Number.isFinite(t) && t > 0 ? t : Number(i.price);
  };
  return {
    id: w.id,
    title: w.title,
    slug: w.slug,
    created_at: toIso(w.created_at),
    item_count: sortedItems.length,
    funded_count: sortedItems.filter((i) => i.funded_at).length,
    contributed_total: sortedItems.reduce(
      (sum, i) => sum + Number(i.contributed),
      0,
    ),
    target_total: sortedItems.reduce(
      (sum, i) => sum + itemEffectiveTarget(i),
      0,
    ),
    commission_total: sortedItems.reduce(
      (sum, i) => sum + Number(i.commission_amount ?? 0),
      0,
    ),
    net_allocated_total: sortedItems.reduce(
      (sum, i) => sum + Number(i.net_allocated ?? 0),
      0,
    ),
    preview_images: pickPreviewImages(sortedItems),
  };
}

export function buildGiftEntryFromContributionRow(
  row: ContributionRow & {
    item: {
      name: string;
      wishlist: {
        title: string;
        slug: string;
        user: { username: string | null };
      };
    } | null;
  },
) {
  if (!row.item) return null;
  const { isAnonymous, name } = resolveGiverDisplayName(row);
  return {
    id: row.id,
    itemName: row.item.name,
    wishlistTitle: row.item.wishlist.title,
    wishlistPath: wishlistSharePath(
      row.item.wishlist.user.username,
      row.item.wishlist.slug,
    ),
    amount: Number(row.amount),
    giverName: name,
    isAnonymous,
    createdAt: toIso(row.created_at),
  };
}
