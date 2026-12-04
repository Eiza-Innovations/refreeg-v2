"use server";

import { prisma } from "@/lib/prisma";
import {
  wishlistCreateSchema,
  wishlistUpdateSchema,
} from "@/lib/schemas/wishlist.schema";
import { slugifyWishlistTitle } from "@/lib/wishlist/slug";
import { resolveOwnerPayoutState } from "@/lib/wishlist/payout";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import { revalidateSharePath } from "@/lib/wishlist/payout.server";
import { mapPrismaToWishlist } from "@/lib/wishlist/mappers";
import type { Wishlist } from "@/types";

import {
  isSlugTakenForUser,
  requireOwnedWishlist,
  requireSession,
} from "./_shared";
import { removeWishlist } from "@/lib/wishlists/remove-wishlist";

export async function createWishlist(input: {
  title: string;
  message?: string;
  isPublic?: boolean;
}): Promise<{ success: boolean; error?: string; data?: Wishlist }> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  const parsed = wishlistCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const owner = await prisma.user.findUnique({
      where: { id: session.user.id },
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
        error: "Set your username before creating a wishlist",
      };
    }

    if (owner.accountType === "organization") {
      const { block } = await getOrganizationGate(session.user.id, "create");
      if (block) return { success: false, error: block.message };
    }

    const payoutState = resolveOwnerPayoutState({
      ...owner,
      isVerified: owner.accountType === "organization" || owner.isVerified,
    });
    if (payoutState !== "ready") {
      return {
        success: false,
        error:
          payoutState === "kyc_pending"
            ? "Verify your identity in Settings before creating a wishlist"
            : "Add your bank account in Settings before creating a wishlist",
      };
    }

    const slug = slugifyWishlistTitle(parsed.data.title);
    if (await isSlugTakenForUser(session.user.id, slug)) {
      return {
        success: false,
        error:
          "You already have a wishlist with this name. Pick a different name.",
      };
    }
    const wishlist = await prisma.wishlists.create({
      data: {
        user_id: session.user.id,
        title: parsed.data.title,
        slug,
        message: parsed.data.message || null,
        is_public: parsed.data.isPublic ?? true,
      },
    });
    return { success: true, data: mapPrismaToWishlist(wishlist) };
  } catch (error) {
    console.error("Error creating wishlist:", error);
    return { success: false, error: "Could not save the wishlist" };
  }
}

export async function updateWishlist(
  wishlistId: string,
  input: { title?: string; message?: string; isPublic?: boolean },
): Promise<{ success: boolean; error?: string; data?: Wishlist }> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  const parsed = wishlistUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const wishlist = await requireOwnedWishlist(wishlistId, session.user.id);
    if (!wishlist) return { success: false, error: "Wishlist not found" };

    const updated = await prisma.wishlists.update({
      where: { id: wishlistId },
      data: {
        ...(parsed.data.title !== undefined
          ? { title: parsed.data.title }
          : {}),
        ...(parsed.data.message !== undefined
          ? { message: parsed.data.message || null }
          : {}),
        ...(parsed.data.isPublic !== undefined
          ? { is_public: parsed.data.isPublic }
          : {}),
      },
    });
    revalidateSharePath(wishlist.user.username, updated.slug);
    return { success: true, data: mapPrismaToWishlist(updated) };
  } catch (error) {
    console.error("Error updating wishlist:", error);
    return { success: false, error: "Could not update the wishlist" };
  }
}

export async function setWishlistStatus(
  wishlistId: string,
  status: "active" | "archived",
): Promise<{ success: boolean; error?: string }> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  try {
    const wishlist = await requireOwnedWishlist(wishlistId, session.user.id);
    if (!wishlist) return { success: false, error: "Wishlist not found" };

    await prisma.wishlists.update({
      where: { id: wishlistId },
      data: { status },
    });
    revalidateSharePath(wishlist.user.username, wishlist.slug);
    return { success: true };
  } catch (error) {
    console.error("Error updating wishlist status:", error);
    return { success: false, error: "Could not update the wishlist" };
  }
}

export async function deleteWishlist(
  wishlistId: string,
): Promise<{ success: boolean; error?: string }> {
  const session = await requireSession();
  if (!session) return { success: false, error: "Not authenticated" };

  try {
    const wishlist = await requireOwnedWishlist(wishlistId, session.user.id);
    if (!wishlist) return { success: false, error: "Wishlist not found" };

    const gifts = await prisma.wishlist_contributions.count({
      where: { item: { wishlist_id: wishlistId } },
    });
    if (gifts > 0) {
      return {
        success: false,
        error:
          "This wishlist already has gifts on it, so its record stays. Archive it instead.",
      };
    }

    await prisma.bookmark.deleteMany({
      where: { target_type: "wishlist", target_id: wishlistId },
    });
    await removeWishlist(wishlistId, {
      deletedBy: "owner",
      deletedReason: "owner deleted wishlist",
    });
    revalidateSharePath(wishlist.user.username, wishlist.slug);
    return { success: true };
  } catch (error) {
    console.error("Error deleting wishlist:", error);
    return { success: false, error: "Could not delete the wishlist" };
  }
}
