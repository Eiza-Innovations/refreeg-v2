"use server";

import { prisma } from "@/lib/prisma";
import {
  wishlistItemSchema,
  wishlistItemUpdateSchema,
  WISHLIST_ITEM_CAP,
} from "@/lib/schemas/wishlist.schema";
import { revalidateSharePath } from "@/lib/wishlist/payout.server";
import { mapPrismaToWishlistItem } from "@/lib/wishlist/mappers";
import {
  priceItemForCommission,
  toKobo,
  koboToDecimalNaira,
  isWishlistCommissionEnabled,
} from "@/lib/wishlist/commission";
import type { WishlistItem } from "@/types";

import {
  requireOwnedItem,
  requireSession,
  type ItemActionResult,
} from "./_shared";

export async function addWishlistItem(
  wishlistId: string,
  input: {
    name: string;
    price: number;
    note?: string;
    imageUrl?: string | null;
  },
): Promise<ItemActionResult> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  // Every wishlist item must have a photo. The schema enforces a non-empty
  // imageUrl, but check first so a null/empty value gets a friendly message
  // instead of a zod "Expected string, received null" one. This is the single
  // backend chokepoint that blocks new items without images — it covers both
  // the create-wishlist flow and adding items to an existing wishlist.
  if (!input.imageUrl || !input.imageUrl.trim()) {
    return { success: false, error: "Add a photo for every item." };
  }

  const parsed = wishlistItemSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const wishlist = await prisma.wishlists.findUnique({
      where: { id: wishlistId },
      select: {
        id: true,
        slug: true,
        user_id: true,
        user: { select: { username: true } },
      },
    });
    if (!wishlist || wishlist.user_id !== session.user.id) {
      return { success: false, error: "Wishlist not found" };
    }

    const existing = await prisma.wishlist_items.findMany({
      where: { wishlist_id: wishlistId },
      select: { id: true, sort_order: true },
    });
    if (existing.length >= WISHLIST_ITEM_CAP) {
      return {
        success: false,
        error: `A wishlist holds up to ${WISHLIST_ITEM_CAP} items`,
      };
    }

    const nextOrder =
      existing.reduce((max, item) => Math.max(max, item.sort_order), -1) + 1;

    // Commission is computed authoritatively on the server from the original
    // price only. The client never supplies commission/target fields.
    const pricing = priceItemForCommission(toKobo(parsed.data.price));

    const item = await prisma.wishlist_items.create({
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
    revalidateSharePath(wishlist.user.username, wishlist.slug);
    return { success: true, data: mapPrismaToWishlistItem(item) };
  } catch (error) {
    console.error("Error adding wishlist item:", error);
    return { success: false, error: "Could not add the item" };
  }
}

export async function updateWishlistItem(
  itemId: string,
  input: {
    name?: string;
    price?: number;
    note?: string;
    imageUrl?: string | null;
    sort_order?: number;
  },
): Promise<ItemActionResult> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  const parsed = wishlistItemUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const item = await requireOwnedItem(itemId, session.user.id);
    if (!item) return { success: false, error: "Item not found" };

    // Price is locked once funding begins: any contribution (pending intent or
    // completed gift), a funded_at stamp, or any allocation row blocks edits.
    // This strengthens the prior "contributions > 0" guard to cover pending
    // reservations and funded items even when net has been reversed to zero.
    const hasFundingHistory =
      item._count.contributions > 0 || Boolean(item.funded_at);
    if (
      parsed.data.price !== undefined &&
      hasFundingHistory &&
      Number(item.price) !== parsed.data.price
    ) {
      return {
        success: false,
        error: "This item has contributions, so its price is locked",
      };
    }

    // Every saved item must end up with a photo. `imageUrl` is optional in the
    // update schema, so a patch that doesn't touch the photo keeps the item's
    // current image_url; a patch that sets it (to a key or to empty/null)
    // overrides it. This single check blocks both clearing an existing image
    // without a replacement and saving a legacy no-image item without adding
    // one — the strict "mandatory photo on every save" rule.
    const nextImageUrl =
      parsed.data.imageUrl !== undefined
        ? parsed.data.imageUrl || null
        : item.image_url;
    if (!nextImageUrl) {
      return { success: false, error: "Add a photo to save this item." };
    }

    // Recompute commission from the (possibly new) original price on unfunded
    // items. Never feed the adjusted target back into price; no compounding
    // because commission derives from `price` alone.
    let commissionPatch: Record<string, unknown> = {};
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
        ...(parsed.data.price !== undefined
          ? { price: parsed.data.price }
          : {}),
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
    revalidateSharePath(item.wishlist.user.username, item.wishlist.slug);
    return { success: true, data: mapPrismaToWishlistItem(updated) };
  } catch (error) {
    console.error("Error updating wishlist item:", error);
    return { success: false, error: "Could not update the item" };
  }
}

export async function deleteWishlistItem(
  itemId: string,
): Promise<{ success: boolean; error?: string }> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  try {
    const item = await requireOwnedItem(itemId, session.user.id);
    if (!item) return { success: false, error: "Item not found" };

    if (item._count.contributions > 0) {
      return {
        success: false,
        error: "Items with contributions cannot be deleted",
      };
    }

    await prisma.wishlist_items.delete({ where: { id: itemId } });
    revalidateSharePath(item.wishlist.user.username, item.wishlist.slug);
    return { success: true };
  } catch (error) {
    console.error("Error deleting wishlist item:", error);
    return { success: false, error: "Could not delete the item" };
  }
}

export async function reorderWishlistItems(
  wishlistId: string,
  orderedItemIds: string[],
): Promise<{ success: boolean; error?: string }> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  try {
    const wishlist = await prisma.wishlists.findUnique({
      where: { id: wishlistId },
      select: {
        id: true,
        slug: true,
        user_id: true,
        user: { select: { username: true } },
      },
    });
    if (!wishlist || wishlist.user_id !== session.user.id) {
      return { success: false, error: "Wishlist not found" };
    }

    const items = await prisma.wishlist_items.findMany({
      where: { wishlist_id: wishlistId },
      select: { id: true },
    });
    const known = new Set(items.map((item) => item.id));
    const matches =
      orderedItemIds.length === items.length &&
      orderedItemIds.every((id) => known.has(id));
    if (!matches) {
      return {
        success: false,
        error: "Item order does not match the wishlist",
      };
    }

    await prisma.$transaction(
      orderedItemIds.map((id, index) =>
        prisma.wishlist_items.update({
          where: { id },
          data: { sort_order: index },
        }),
      ),
    );
    revalidateSharePath(wishlist.user.username, wishlist.slug);
    return { success: true };
  } catch (error) {
    console.error("Error reordering wishlist items:", error);
    return { success: false, error: "Could not reorder the items" };
  }
}
