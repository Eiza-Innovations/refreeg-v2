import type { Prisma } from "@prisma/client";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";
import { prisma } from "@/lib/prisma";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import {
  WISHLIST_CONTRIBUTION_MIN,
  WISHLIST_ITEM_CAP,
  wishlistItemSchema,
  wishlistItemUpdateSchema,
} from "@/lib/schemas/wishlist.schema";
import {
  isWishlistCommissionEnabled,
  koboToDecimalNaira,
  priceItemForCommission,
  toKobo,
} from "@/lib/wishlist/commission";
import {
  assertWishlistAcceptingGifts,
  WishlistGiftBlockedError,
} from "@/lib/wishlist/giving";
import { mapPrismaToWishlistItem } from "@/lib/wishlist/mappers";
import type {
  AddWishlistItemInput,
  UpdateWishlistItemInput,
  WishlistActionResult,
  WishlistItem,
  WishlistQuotePayload,
} from "@/types/wishlist-types";

async function findOwnedWishlistItem(
  itemId: string,
  userId: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const item = await db.wishlist_items.findUnique({
    where: { id: itemId },
    include: {
      wishlist: {
        select: {
          user_id: true,
          slug: true,
          deleted_at: true,
          user: { select: { username: true } },
        },
      },
      _count: {
        select: {
          contributions: { where: { status: "completed" } },
        },
      },
    },
  });
  if (!item || item.wishlist.user_id !== userId || item.wishlist.deleted_at) {
    return null;
  }
  return item;
}

export async function addWishlistItemCore(
  userId: string,
  wishlistId: string,
  input: AddWishlistItemInput,
  options: { requireOwnedUploadKey?: boolean } = {},
): Promise<
  WishlistActionResult<
    WishlistItem & { ownerUsername: string | null; slug: string }
  >
> {
  if (!input.imageUrl || !input.imageUrl.trim()) {
    return {
      success: false,
      status: 400,
      error: "Add a photo for every item.",
    };
  }

  const parsed = wishlistItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      status: 400,
      error: parsed.error.issues[0]?.message,
    };
  }

  if (
    options.requireOwnedUploadKey &&
    !isOwnUploadKey(parsed.data.imageUrl, "wishlist-items", userId)
  ) {
    return {
      success: false,
      status: 400,
      error: "Invalid item image upload key",
    };
  }

  const runCreate = async (db: Prisma.TransactionClient | typeof prisma) => {
    const wishlist = await db.wishlists.findFirst({
      where: { id: wishlistId, user_id: userId, deleted_at: null },
      select: {
        id: true,
        slug: true,
        user: { select: { username: true } },
      },
    });
    if (!wishlist) {
      return {
        success: false,
        status: 404,
        error: "Wishlist not found",
      } as const;
    }

    const existing = await db.wishlist_items.findMany({
      where: { wishlist_id: wishlistId },
      select: { id: true, sort_order: true },
    });
    if (existing.length >= WISHLIST_ITEM_CAP) {
      return {
        success: false,
        status: 400,
        error: `A wishlist holds up to ${WISHLIST_ITEM_CAP} items`,
      } as const;
    }

    const nextOrder =
      existing.reduce((max, item) => Math.max(max, item.sort_order), -1) + 1;
    const pricing = priceItemForCommission(toKobo(parsed.data.price));

    const item = await db.wishlist_items.create({
      data: {
        wishlist_id: wishlistId,
        name: parsed.data.name,
        price: parsed.data.price,
        note: parsed.data.note || null,
        image_url: parsed.data.imageUrl || null,
        sort_order: nextOrder,
        pricing_version: pricing.pricingVersion,
        commission_rate_bps: pricing.commissionRateBps,
        commission_amount: koboToDecimalNaira(pricing.commissionAmountKobo),
        funding_target: koboToDecimalNaira(pricing.fundingTargetKobo),
        legacy_net_baseline: koboToDecimalNaira(pricing.legacyNetBaselineKobo),
        ...(isWishlistCommissionEnabled()
          ? { commission_applied_at: new Date() }
          : {}),
      },
    });

    return {
      success: true,
      status: 201,
      data: {
        ...mapPrismaToWishlistItem(item),
        ownerUsername: wishlist.user.username,
        slug: wishlist.slug,
      },
    } as const;
  };

  return prisma.$transaction((tx) => runCreate(tx));
}

export async function updateWishlistItemCore(
  userId: string,
  itemId: string,
  input: UpdateWishlistItemInput,
  options: { requireOwnedUploadKey?: boolean } = {},
): Promise<
  WishlistActionResult<
    WishlistItem & { ownerUsername: string | null; slug: string }
  >
> {
  const parsed = wishlistItemUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      status: 400,
      error: parsed.error.issues[0]?.message,
    };
  }

  const item = await findOwnedWishlistItem(itemId, userId);
  if (!item) {
    return { success: false, status: 404, error: "Item not found" };
  }

  const hasFundingHistory =
    item._count.contributions > 0 || Boolean(item.funded_at);
  if (
    parsed.data.price !== undefined &&
    hasFundingHistory &&
    Number(item.price) !== parsed.data.price
  ) {
    return {
      success: false,
      status: 409,
      error: "This item has contributions, so its price is locked",
    };
  }

  const nextImageUrl =
    parsed.data.imageUrl !== undefined
      ? parsed.data.imageUrl || null
      : item.image_url;
  if (!nextImageUrl) {
    return {
      success: false,
      status: 400,
      error: "Add a photo to save this item.",
    };
  }

  if (
    options.requireOwnedUploadKey &&
    parsed.data.imageUrl !== undefined &&
    parsed.data.imageUrl !== item.image_url &&
    !isOwnUploadKey(nextImageUrl, "wishlist-items", userId)
  ) {
    return {
      success: false,
      status: 400,
      error: "Invalid item image upload key",
    };
  }

  let commissionPatch: Prisma.wishlist_itemsUpdateInput = {};
  if (
    parsed.data.price !== undefined &&
    !hasFundingHistory &&
    Number(item.price) !== parsed.data.price
  ) {
    const pricing = priceItemForCommission(toKobo(parsed.data.price));
    commissionPatch = {
      pricing_version: pricing.pricingVersion,
      commission_rate_bps: pricing.commissionRateBps,
      commission_amount: koboToDecimalNaira(pricing.commissionAmountKobo),
      funding_target: koboToDecimalNaira(pricing.fundingTargetKobo),
      ...(isWishlistCommissionEnabled()
        ? { commission_applied_at: new Date() }
        : {}),
    };
  }

  const updated = await prisma.wishlist_items.update({
    where: { id: itemId },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.price !== undefined ? { price: parsed.data.price } : {}),
      ...(parsed.data.note !== undefined
        ? { note: parsed.data.note || null }
        : {}),
      ...(parsed.data.imageUrl !== undefined
        ? { image_url: parsed.data.imageUrl || null }
        : {}),
      ...(parsed.data.sort_order !== undefined
        ? { sort_order: parsed.data.sort_order }
        : {}),
      ...commissionPatch,
    },
  });

  return {
    success: true,
    data: {
      ...mapPrismaToWishlistItem(updated),
      ownerUsername: item.wishlist.user.username,
      slug: item.wishlist.slug,
    },
  };
}

export async function deleteWishlistItemCore(
  userId: string,
  itemId: string,
): Promise<
  WishlistActionResult<{ ownerUsername: string | null; slug: string }>
> {
  try {
    return await prisma.$transaction(async (tx) => {
      const item = await findOwnedWishlistItem(itemId, userId, tx);
      if (!item) {
        return { success: false, status: 404, error: "Item not found" };
      }

      if (item._count.contributions > 0) {
        return {
          success: false,
          status: 409,
          error: "Items with contributions cannot be deleted",
        };
      }

      await tx.wishlist_contributions.deleteMany({
        where: { item_id: itemId, status: { not: "completed" } },
      });
      await tx.wishlist_items.delete({ where: { id: itemId } });
      return {
        success: true,
        data: {
          ownerUsername: item.wishlist.user.username,
          slug: item.wishlist.slug,
        },
      };
    });
  } catch (error: unknown) {
    if ((error as { code?: string })?.code === "P2025") {
      return { success: false, status: 404, error: "Item not found" };
    }
    throw error;
  }
}

export async function quoteWishlistGiftCore(
  wishlistItemId: string,
  amount: number,
  isInternational = false,
): Promise<WishlistActionResult<WishlistQuotePayload>> {
  if (!Number.isFinite(amount) || amount < WISHLIST_CONTRIBUTION_MIN) {
    return {
      success: false,
      status: 400,
      error: `The smallest gift is ₦${WISHLIST_CONTRIBUTION_MIN}.`,
    };
  }

  try {
    const { quote } = await assertWishlistAcceptingGifts(
      wishlistItemId,
      amount,
    );
    const wishlistCommission = quote.commissionTotal || undefined;
    const breakdown = calculatePaymentBreakdown({
      amount,
      provider: "paystack",
      tipAmount: 0,
      isInternational,
      commission: wishlistCommission,
    });

    return {
      success: true,
      data: {
        quote: {
          parts: quote.parts.map((p) => ({
            itemId: p.itemId,
            itemName: p.itemName,
            amount: p.gross / 100,
          })),
          residue: quote.residue,
          capacity: quote.capacity,
        },
        breakdown: {
          amount,
          serviceFee: breakdown.serviceFee,
          providerFee: breakdown.providerFee,
          commission: quote.commissionTotal,
          creatorNet: quote.netTotal,
          total: breakdown.totalCharge,
        },
      },
    };
  } catch (error) {
    if (error instanceof WishlistGiftBlockedError) {
      return { success: false, status: 422, error: error.message };
    }
    throw error;
  }
}
