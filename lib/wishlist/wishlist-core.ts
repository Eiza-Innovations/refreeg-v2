import { prisma } from "@/lib/prisma";
import { resolvePublicDisplayName } from "@/lib/users/display-name";
import {
  wishlistCreateSchema,
  wishlistUpdateSchema,
} from "@/lib/schemas/wishlist.schema";
import { wishlistGiftDonorFilter } from "@/lib/wishlist/giving";
import {
  mapPrismaToWishlist,
  mapPrismaToWishlistItem,
} from "@/lib/wishlist/mappers";
import { getWishlistOwnerVerification } from "@/lib/wishlist/owner-verification";
import { resolveOwnerPayoutState } from "@/lib/wishlist/payout";
import { sortWishlistItemsByProgress } from "@/lib/wishlist/remaining";
import { slugifyWishlistTitle } from "@/lib/wishlist/slug";
import {
  buildGiftEntryFromContributionRow,
  buildPublicWishlistSummary,
  contributionRowSelect,
  mapContributionRowsToContributors,
  publicUserSelect,
} from "@/lib/wishlist/wishlist-presenters";
import {
  removeWishlist,
  WishlistDeleteBlockedError,
} from "@/lib/wishlists/remove-wishlist";
import type {
  CreateWishlistInput,
  UpdateWishlistInput,
  Wishlist,
  WishlistActionResult,
  WishlistContributionRow,
  WishlistDetailPayload,
  WishlistDiscoverPage,
  WishlistDiscoverSort,
  WishlistGiftContributionRow,
  WishlistGiftEntry,
  WishlistReadiness,
  WishlistUserListPayload,
} from "@/types/wishlist-types";

export async function getWishlistReadinessCore(
  userId: string,
): Promise<WishlistReadiness> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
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
      blockMessage: "Account not found.",
    };
  }

  const { isVerified: kycVerified, block } = await getWishlistOwnerVerification(
    userId,
    user,
  );
  const payoutState = resolveOwnerPayoutState({
    ...user,
    isVerified: kycVerified,
  });

  return {
    signedIn: true,
    username: user.username,
    payoutState,
    kycVerified,
    bankAdded: Boolean(user.subAccountCode),
    blockMessage: block?.message ?? null,
  };
}

export async function createWishlistCore(
  userId: string,
  input: CreateWishlistInput,
): Promise<WishlistActionResult<Wishlist>> {
  const parsed = wishlistCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      status: 400,
      error: parsed.error.issues[0]?.message,
    };
  }

  const owner = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      username: true,
      isVerified: true,
      subAccountCode: true,
      accountType: true,
    },
  });
  if (!owner?.username) {
    return {
      success: false,
      status: 403,
      error: "Set your username before creating a wishlist",
    };
  }

  const { isVerified, block } = await getWishlistOwnerVerification(
    userId,
    owner,
  );
  if (block) return { success: false, status: 403, error: block.message };

  const payoutState = resolveOwnerPayoutState({ ...owner, isVerified });
  if (payoutState !== "ready") {
    return {
      success: false,
      status: 403,
      error:
        payoutState === "kyc_pending"
          ? "Verify your identity in Settings before creating a wishlist"
          : "Add your bank account in Settings before creating a wishlist",
    };
  }

  const slug = slugifyWishlistTitle(parsed.data.title);
  const existing = await prisma.wishlists.findFirst({
    where: { user_id: userId, slug },
    select: { id: true },
  });
  if (existing) {
    return {
      success: false,
      status: 409,
      error:
        "You already have a wishlist with this name. Pick a different name.",
    };
  }

  try {
    const wishlist = await prisma.wishlists.create({
      data: {
        user_id: userId,
        title: parsed.data.title,
        slug,
        message: parsed.data.message || null,
        is_public: parsed.data.isPublic ?? true,
      },
    });
    return { success: true, status: 201, data: mapPrismaToWishlist(wishlist) };
  } catch (error: unknown) {
    if ((error as { code?: string })?.code === "P2002") {
      return {
        success: false,
        status: 409,
        error:
          "You already have a wishlist with this name. Pick a different name.",
      };
    }
    throw error;
  }
}

export async function updateWishlistCore(
  userId: string,
  wishlistId: string,
  input: UpdateWishlistInput,
): Promise<WishlistActionResult<Wishlist & { ownerUsername: string | null }>> {
  const { status, ...meta } = input;
  const parsed = wishlistUpdateSchema.safeParse(meta);
  if (!parsed.success) {
    return {
      success: false,
      status: 400,
      error: parsed.error.issues[0]?.message,
    };
  }

  const wishlist = await prisma.wishlists.findFirst({
    where: { id: wishlistId, user_id: userId, deleted_at: null },
    select: {
      id: true,
      user: { select: { username: true } },
    },
  });
  if (!wishlist) {
    return { success: false, status: 404, error: "Wishlist not found" };
  }

  const updated = await prisma.wishlists.update({
    where: { id: wishlistId },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.message !== undefined
        ? { message: parsed.data.message || null }
        : {}),
      ...(parsed.data.isPublic !== undefined
        ? { is_public: parsed.data.isPublic }
        : {}),
      ...(status !== undefined ? { status } : {}),
    },
  });

  return {
    success: true,
    data: {
      ...mapPrismaToWishlist(updated),
      ownerUsername: wishlist.user.username,
    },
  };
}

export async function deleteWishlistCore(
  userId: string,
  wishlistId: string,
): Promise<
  WishlistActionResult<{ ownerUsername: string | null; slug: string }>
> {
  const wishlist = await prisma.wishlists.findFirst({
    where: { id: wishlistId, user_id: userId, deleted_at: null },
    select: {
      id: true,
      slug: true,
      user: { select: { username: true } },
    },
  });
  if (!wishlist) {
    return { success: false, status: 404, error: "Wishlist not found" };
  }

  const gifts = await prisma.wishlist_contributions.count({
    where: { item: { wishlist_id: wishlistId }, status: "completed" },
  });
  if (gifts > 0) {
    return {
      success: false,
      status: 409,
      error:
        "This wishlist already has gifts on it, so its record stays. Archive it instead.",
    };
  }

  try {
    await removeWishlist(wishlistId, {
      deletedBy: "owner",
      deletedReason: "owner deleted wishlist",
    });
  } catch (error) {
    if (error instanceof WishlistDeleteBlockedError) {
      return { success: false, status: 409, error: error.message };
    }
    throw error;
  }

  await prisma.bookmark.deleteMany({
    where: { target_type: "wishlist", target_id: wishlistId },
  });

  return {
    success: true,
    data: { ownerUsername: wishlist.user.username, slug: wishlist.slug },
  };
}

export async function listDiscoverableWishlistsCore(
  limit = 12,
  offset = 0,
  sort: WishlistDiscoverSort = "newest",
): Promise<WishlistDiscoverPage> {
  const safeLimit = Math.min(Math.max(limit, 1), 24);
  const safeOffset = Math.max(offset, 0);
  const where = {
    status: "active",
    is_public: true,
    deleted_at: null,
    items: { some: {} },
    user: { username: { not: null } },
  };

  const popularPoolSize = Math.min(
    Math.max((safeOffset + safeLimit) * 4, 48),
    100,
  );
  const [rows, total] = await Promise.all([
    prisma.wishlists.findMany({
      where,
      include: {
        items: { orderBy: { sort_order: "asc" } },
        user: { select: { username: true, displayName: true, fullName: true } },
      },
      orderBy: { created_at: "desc" },
      skip: sort === "popular" ? 0 : safeOffset,
      take: sort === "popular" ? popularPoolSize : safeLimit,
    }),
    prisma.wishlists.count({ where }),
  ]);

  const mapped = rows.flatMap((w) => {
    const ownerUsername = w.user.username;
    if (!ownerUsername) return [];
    return [
      {
        ...buildPublicWishlistSummary(w),
        ownerUsername,
        ownerName: resolvePublicDisplayName(w.user, ownerUsername),
      },
    ];
  });

  if (sort === "popular") {
    mapped.sort((a, b) => {
      const aHasGifts = a.contributed_total > 0 ? 1 : 0;
      const bHasGifts = b.contributed_total > 0 ? 1 : 0;
      if (bHasGifts !== aHasGifts) return bHasGifts - aHasGifts;
      if (b.contributed_total !== a.contributed_total) {
        return b.contributed_total - a.contributed_total;
      }
      return (
        new Date(b.created_at ?? 0).getTime() -
        new Date(a.created_at ?? 0).getTime()
      );
    });
    return {
      wishlists: mapped.slice(safeOffset, safeOffset + safeLimit),
      total,
    };
  }

  return { wishlists: mapped, total };
}

export async function listUserWishlistsCore(
  userId: string,
): Promise<WishlistUserListPayload> {
  const [owner, wishlists] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { username: true },
    }),
    prisma.wishlists.findMany({
      where: { user_id: userId, deleted_at: null },
      include: {
        items: { orderBy: { sort_order: "asc" } },
      },
      orderBy: { created_at: "desc" },
    }),
  ]);

  return {
    username: owner?.username ?? null,
    wishlists: wishlists.map((w) => ({
      ...mapPrismaToWishlist(w),
      items: sortWishlistItemsByProgress(w.items).map(mapPrismaToWishlistItem),
    })),
  };
}

export async function getWishlistByUsernameAndSlugCore(
  username: string,
  slug: string,
  viewerUserId?: string | null,
): Promise<WishlistActionResult<WishlistDetailPayload>> {
  const user = await prisma.user.findFirst({
    where: { username: { equals: username, mode: "insensitive" } },
    select: {
      id: true,
      username: true,
      displayName: true,
      fullName: true,
      profilePhoto: true,
      isVerified: true,
      subAccountCode: true,
    },
  });
  if (!user || !user.username) {
    return { success: false, status: 404, error: "Wishlist not found" };
  }

  const wishlist = await prisma.wishlists.findFirst({
    where: { user_id: user.id, slug, deleted_at: null },
    include: {
      items: { orderBy: { sort_order: "asc" } },
    },
  });
  if (!wishlist) {
    return { success: false, status: 404, error: "Wishlist not found" };
  }

  const viewerIsOwner = Boolean(
    viewerUserId && viewerUserId === wishlist.user_id,
  );
  if (!wishlist.is_public && !viewerIsOwner) {
    return { success: false, status: 404, error: "Wishlist not found" };
  }

  const giverRows = (await prisma.wishlist_contributions.findMany({
    where: { item: { wishlist_id: wishlist.id }, status: "completed" },
    orderBy: { created_at: "desc" },
    take: 100,
    select: contributionRowSelect,
  })) as unknown as WishlistContributionRow[];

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
      ownerUsername: user.username,
      ownerName: resolvePublicDisplayName(user, user.username),
      ownerPhotoUrl: user.profilePhoto ?? null,
      viewerIsOwner,
      ownerPayoutReady: ownerPayoutState === "ready",
      ownerPayoutState,
      givers: mapContributionRowsToContributors(giverRows),
    },
  };
}

export async function listUserWishlistGiftsCore(
  userId: string,
): Promise<WishlistGiftEntry[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user) return [];

  const rows = (await prisma.wishlist_contributions.findMany({
    where: wishlistGiftDonorFilter(user.id, user.email),
    orderBy: { created_at: "desc" },
    take: 100,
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
  })) as unknown as WishlistGiftContributionRow[];

  return rows
    .map(buildGiftEntryFromContributionRow)
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
}
