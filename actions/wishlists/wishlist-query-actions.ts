"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { sortWishlistItemsByProgress } from "@/lib/wishlist/remaining";
import { resolveOwnerPayoutState } from "@/lib/wishlist/payout";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import {
  mapPrismaToWishlist,
  mapPrismaToWishlistItem,
} from "@/lib/wishlist/mappers";
import { resolvePublicDisplayName } from "@/lib/users/display-name";
import type { WishlistOwnerPayoutState, WishlistWithItems } from "@/types";

import { buildPublicWishlistSummary } from "./_shared";

export async function getWishlistByUsernameAndSlug(
  username: string,
  slug: string,
): Promise<{
  success: boolean;
  error?: string;
  data?: {
    wishlist: WishlistWithItems;
    ownerUsername: string;
    viewerIsOwner: boolean;
    ownerPayoutReady: boolean;
    ownerPayoutState: WishlistOwnerPayoutState;
  };
}> {
  try {
    const user = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        isVerified: true,
        subAccountCode: true,
      },
    });
    if (!user) return { success: false, error: "Wishlist not found" };

    const wishlist = await prisma.wishlists.findFirst({
      where: { user_id: user.id, slug, deleted_at: null },
      include: {
        items: { orderBy: { sort_order: "asc" } },
      },
    });
    if (!wishlist) return { success: false, error: "Wishlist not found" };

    const session = await auth();
    const ownerPayoutState = resolveOwnerPayoutState(user);
    return {
      success: true,
      data: {
        wishlist: {
          ...mapPrismaToWishlist(wishlist),
          items: sortWishlistItemsByProgress(wishlist.items).map(
            mapPrismaToWishlistItem,
          ),
        },
        ownerUsername: username,
        viewerIsOwner: session?.user?.id === wishlist.user_id,
        ownerPayoutReady: ownerPayoutState === "ready",
        ownerPayoutState,
      },
    };
  } catch (error) {
    console.error("Error loading wishlist:", error);
    return { success: false, error: "Could not load the wishlist" };
  }
}

export async function getWishlistCreationReadiness(): Promise<{
  signedIn: boolean;
  username: string | null;
  payoutState: WishlistOwnerPayoutState;
  kycVerified: boolean;
  bankAdded: boolean;
}> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      signedIn: false,
      username: null,
      payoutState: "kyc_pending",
      kycVerified: false,
      bankAdded: false,
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      username: true,
      isVerified: true,
      subAccountCode: true,
      accountType: true,
    },
  });
  if (!user) {
    return {
      signedIn: false,
      username: null,
      payoutState: "kyc_pending",
      kycVerified: false,
      bankAdded: false,
    };
  }

  const kycVerified =
    user.accountType === "organization"
      ? !(await getOrganizationGate(session.user.id, "create")).block
      : Boolean(user.isVerified);

  return {
    signedIn: true,
    username: user.username,
    payoutState: resolveOwnerPayoutState({ ...user, isVerified: kycVerified }),
    kycVerified,
    bankAdded: Boolean(user.subAccountCode),
  };
}

export async function listUserWishlists(): Promise<{
  success: boolean;
  error?: string;
  data?: { username: string | null; wishlists: WishlistWithItems[] };
}> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Not authenticated" };

  try {
    const [owner, wishlists] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: { username: true },
      }),
      prisma.wishlists.findMany({
        where: { user_id: session.user.id, deleted_at: null },
        include: {
          items: { orderBy: { sort_order: "asc" } },
        },
        orderBy: { created_at: "desc" },
      }),
    ]);
    return {
      success: true,
      data: {
        username: owner?.username ?? null,
        wishlists: wishlists.map((w) => ({
          ...mapPrismaToWishlist(w),
          items: sortWishlistItemsByProgress(w.items).map(
            mapPrismaToWishlistItem,
          ),
        })),
      },
    };
  } catch (error) {
    console.error("Error listing wishlists:", error);
    return { success: false, error: "Could not load your wishlists" };
  }
}

export async function listPublicWishlistsByUsername(username: string): Promise<{
  success: boolean;
  error?: string;
  data?: import("@/types").PublicWishlistSummary[];
}> {
  try {
    const owner = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    if (!owner) return { success: true, data: [] };

    const viewer = await auth();
    const viewerIsOwner = viewer?.user?.id === owner.id;

    const wishlists = await prisma.wishlists.findMany({
      where: {
        user_id: owner.id,
        status: "active",
        deleted_at: null,
        ...(viewerIsOwner ? {} : { is_public: true }),
      },
      include: {
        items: { orderBy: { sort_order: "asc" } },
      },
      orderBy: { created_at: "desc" },
    });

    return {
      success: true,
      data: wishlists.map((w) => buildPublicWishlistSummary(w)),
    };
  } catch (error) {
    console.error("Error listing public wishlists:", error);
    return { success: false, error: "Could not load wishlists" };
  }
}

export async function listDiscoverableWishlists(limit = 12): Promise<{
  success: boolean;
  error?: string;
  data?: import("@/types").DiscoverableWishlist[];
}> {
  try {
    const rows = await prisma.wishlists.findMany({
      where: {
        status: "active",
        is_public: true,
        deleted_at: null,
        items: { some: {} },
        user: { username: { not: null } },
      },
      include: {
        items: { orderBy: { sort_order: "asc" } },
        user: { select: { username: true, displayName: true, fullName: true } },
      },
      orderBy: { created_at: "desc" },
      take: Math.min(Math.max(limit, 1), 24),
    });

    return {
      success: true,
      data: rows
        .flatMap((w) => {
          const ownerUsername = w.user.username;
          if (!ownerUsername) return [];
          return [
            {
              ...buildPublicWishlistSummary(w),
              ownerUsername,
              ownerName: resolvePublicDisplayName(w.user, ownerUsername),
            },
          ];
        })
        .sort((a, b) => b.contributed_total - a.contributed_total),
    };
  } catch (error) {
    console.error("Error listing discoverable wishlists:", error);
    return { success: false, error: "Could not load wishlists" };
  }
}
