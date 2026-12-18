import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";

export {
  buildGiftEntryFromContributionRow,
  buildPublicWishlistSummary,
  contributionRowSelect,
  mapContributionRowsToContributors,
  publicUserSelect,
  resolveGiverDisplayName,
} from "@/lib/wishlist/wishlist-presenters";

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
