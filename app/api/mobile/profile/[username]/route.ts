import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { wishlistGiftDonorFilter } from "@/lib/wishlist/giving";
import { buildPublicWishlistSummary } from "@/lib/wishlist/wishlist-presenters";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import {
  cryptoGivingSummary,
  cryptoRaisedByCause,
} from "@/lib/donations/crypto-donations";

export async function OPTIONS() {
  return handleCorsPreflight();
}

const PUBLIC_PROFILE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  displayName: true,
  username: true,
  bio: true,
  profilePhoto: true,
  isVerified: true,
  accountType: true,
  location: true,
} as const;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  try {
    const { username } = await params;

    if (!username) {
      return apiError("Username or user ID is required", 400);
    }

    const { user: authUser } = await authenticateMobileRequest(request);

    let profile = null;
    if (isUuid(username)) {
      profile = await prisma.user.findUnique({
        where: { id: username },
        select: PUBLIC_PROFILE_USER_SELECT,
      });
    }

    if (!profile) {
      profile = await prisma.user.findUnique({
        where: { username },
        select: PUBLIC_PROFILE_USER_SELECT,
      });
    }

    if (!profile) {
      profile = await prisma.user.findFirst({
        where: {
          OR: [
            { username: { equals: username, mode: "insensitive" } },
            { fullName: { equals: username, mode: "insensitive" } },
          ],
        },
        select: PUBLIC_PROFILE_USER_SELECT,
      });
    }

    if (!profile) {
      return apiError("Profile not found", 404);
    }

    const causes = await prisma.cause.findMany({
      where: {
        userId: profile.id,
        deleted_at: null,
        paused: false,
        compliance_paused: false,
        status: { in: ["approved", "active", "completed"] },
      },
      select: {
        id: true,
        title: true,
        category: true,
        goal: true,
        raised: true,
        status: true,
        image: true,
        daysActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const causeIds = causes.map((c) => c.id);

    const campaignsCount = causes.length;
    const deliveredAmount = causes.reduce(
      (acc, c) => acc + Number(c.raised || 0),
      0,
    );

    const [fiatDonors, cryptoByCause] = await Promise.all([
      causeIds.length > 0
        ? prisma.donation.count({
            where: {
              causeId: { in: causeIds },
              status: { in: ["completed", "successful"] },
            },
          })
        : 0,
      cryptoRaisedByCause(causeIds),
    ]);
    const donorsCount =
      fiatDonors +
      Object.values(cryptoByCause).reduce((sum, c) => sum + c.count, 0);

    const [fiatMade, cryptoMade, wishlistGifts, publicWishlists] =
      await Promise.all([
        prisma.donation.count({
          where: { userId: profile.id, status: "completed" },
        }),
        cryptoGivingSummary(profile.id),
        prisma.wishlist_contributions.count({
          where: wishlistGiftDonorFilter(profile.id, profile.email),
        }),
        prisma.wishlists.findMany({
          where: {
            user_id: profile.id,
            status: "active",
            deleted_at: null,
            is_public: true,
          },
          include: {
            items: { orderBy: { sort_order: "asc" } },
          },
          orderBy: { created_at: "desc" },
          take: 10,
        }),
      ]);

    let isFollowing = false;
    if (authUser?.id && causeIds.length > 0) {
      const follow = await prisma.campaign_follows.findFirst({
        where: {
          user_id: authUser.id,
          cause_id: { in: causeIds },
        },
      });
      isFollowing = !!follow;
    }

    const donationsMade = fiatMade + cryptoMade.count;

    return apiSuccess({
      profile: {
        id: profile.id,
        name: profile.fullName || profile.displayName || "Creator",
        username: profile.username,
        bio: profile.bio || null,
        photoUrl: profile.profilePhoto || null,
        isVerified: !!profile.isVerified,
        accountType: profile.accountType || "individual",
        location: profile.location || null,
      },
      stats: {
        campaignsCount,
        deliveredAmount,
        donorsCount,
        donationsMade,
        wishlistGifts,
      },
      causes: causes.map((c) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        goal: Number(c.goal),
        raised: Number(c.raised || 0),
        status: c.status,
        image: c.image,
        daysActive: c.daysActive,
        createdAt: c.createdAt,
      })),
      wishlists: publicWishlists.map((w) => ({
        ...buildPublicWishlistSummary(w),
        ownerUsername: profile.username,
      })),
      isFollowing,
    });
  } catch (error: unknown) {
    console.error("Mobile API Get Profile by Username Error:", error);
    return apiError("Internal server error", 500);
  }
}
