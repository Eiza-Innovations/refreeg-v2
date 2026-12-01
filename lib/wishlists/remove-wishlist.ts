import { prisma } from "@/lib/prisma";

/** Thrown when a wishlist cannot be removed, with a message fit to show. */
export class WishlistDeleteBlockedError extends Error {}

export interface RemoveWishlistOptions {
  /** Who triggered the soft delete: "owner" | "admin" | "account-deletion". */
  deletedBy?: string;
  /** Free-text reason (moderation, takedown, erasure, etc.). */
  deletedReason?: string;
}

/**
 * Soft-deletes a no-gift wishlist instead of hard-deleting it, so gift and
 * contribution history stay stable (Ticket 14).
 *
 * A wishlist that has received completed gifts is NEVER deleted —
 * `WishlistDeleteBlockedError` is thrown. (On account erasure, gift-bearing
 * wishlists are kept and their contributions anonymized by the account-
 * deletion flow, the way donations are; see lib/auth/account-deletion.ts.)
 *
 * What happens for a deletable wishlist:
 *  - The wishlist row is tombstoned (deleted_at / deleted_by / deleted_reason)
 *    and its title, message, image and admin notes are scrubbed; is_public is
 *    forced false.
 *  - wishlist_items rows are kept (so FKs from any historical contributions
 *    stay valid) but their name, note and image are scrubbed.
 *
 * The caller must already have checked ownership.
 */
export async function removeWishlist(
  wishlistId: string,
  options: RemoveWishlistOptions = {},
): Promise<void> {
  const deletedBy = options.deletedBy ?? "owner";
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const giftCount = await tx.wishlist_contributions.count({
      where: {
        item: { wishlist_id: wishlistId },
        status: "completed",
      },
    });
    if (giftCount > 0) {
      throw new WishlistDeleteBlockedError(
        "This wishlist has received gifts, so it can't be deleted. Contact support if it needs to be removed.",
      );
    }

    // Scrub item text/media (keep rows so historical FKs stay valid).
    await tx.wishlist_items.updateMany({
      where: { wishlist_id: wishlistId },
      data: {
        name: "[Removed item]",
        note: null,
        image_url: null,
      },
    });

    // Tombstone the wishlist and scrub its own PII/media.
    await tx.wishlists.update({
      where: { id: wishlistId },
      data: {
        title: "[Removed wishlist]",
        message: null,
        image_url: null,
        admin_notes: null,
        is_public: false,
        deleted_at: now,
        deleted_by: deletedBy,
        deleted_reason: options.deletedReason ?? null,
      },
    });
  });
}
