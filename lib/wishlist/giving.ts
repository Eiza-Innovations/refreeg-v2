import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { WISHLIST_CONTRIBUTION_MIN } from "@/lib/schemas/wishlist.schema";
import { buildFillPlan } from "@/lib/wishlist/overflow";

export const UNVERIFIED_WISHLIST_CAP = 500_000;

export interface WishlistOwnerSnapshot {
  id: string;
  fullName: string | null;
  username: string | null;
  email: string | null;
  subAccountCode: string | null;
  flutterwaveSubAccountId: string | null;
  accountNumber: string | null;
  bankName: string | null;
}

/**
 * Checks every invariant before a wishlist gift touches a payment provider:
 * the item exists on an active wishlist, it is not already fully funded,
 * the requested amount fits within the wishlist's total remaining room
 * (this item plus any open siblings it can overflow onto), and an
 * unverified owner has not passed their ₦500k cap. Throws on failure.
 */
export async function assertWishlistAcceptingGifts(
  wishlistItemId: string,
  amount: number,
): Promise<{
  owner: WishlistOwnerSnapshot;
  remaining: number;
  otherRemaining: number;
}> {
  const item = await prisma.wishlist_items.findUnique({
    where: { id: wishlistItemId },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      funded_at: true,
      wishlist_id: true,
      wishlist: {
        select: {
          status: true,
          user: {
            select: {
              id: true,
              fullName: true,
              username: true,
              email: true,
              subAccountCode: true,
              flutterwaveSubAccountId: true,
              accountNumber: true,
              bankName: true,
            },
          },
        },
      },
    },
  });

  if (!item) {
    throw new Error("This wishlist item is no longer listed.");
  }

  if (item.wishlist.status !== "active") {
    throw new Error("This wishlist is archived, so giving is paused.");
  }

  const remaining = Math.max(Number(item.price) - Number(item.contributed), 0);

  if (item.funded_at || remaining <= 0) {
    throw new Error("This item is fully funded, kindly pick another");
  }

  const openItems = await prisma.wishlist_items.findMany({
    where: { wishlist_id: item.wishlist_id, funded_at: null },
    select: { id: true, name: true, price: true, contributed: true },
  });

  const otherRemaining = openItems.reduce((sum, other) => {
    if (other.id === item.id) return sum;
    return sum + Math.max(Number(other.price) - Number(other.contributed), 0);
  }, 0);

  if (remaining < WISHLIST_CONTRIBUTION_MIN && otherRemaining <= 0) {
    throw new Error("This item is fully funded, kindly pick another");
  }

  const plan = buildFillPlan(
    {
      id: item.id,
      name: item.name,
      price: Number(item.price),
      contributed: Number(item.contributed),
    },
    amount,
    openItems.map((other) => ({
      id: other.id,
      name: other.name,
      price: Number(other.price),
      contributed: Number(other.contributed),
    })),
  );

  if (plan.residue > 0) {
    throw new Error(
      otherRemaining > 0
        ? `This item only needs ₦${remaining.toLocaleString()} more; the rest can go to other items, but ₦${amount.toLocaleString()} is more than this wishlist can take right now.`
        : `Only ₦${remaining.toLocaleString()} can be given to this item.`,
    );
  }

  const owner: WishlistOwnerSnapshot = item.wishlist.user;

  if (!owner.subAccountCode) {
    const totals = await prisma.wishlist_contributions.aggregate({
      where: {
        status: "completed",
        item: { wishlist: { user_id: owner.id } },
      },
      _sum: { amount: true },
    });
    const collected = Number(totals._sum.amount ?? 0);
    if (collected + amount > UNVERIFIED_WISHLIST_CAP) {
      const capLeft = Math.max(UNVERIFIED_WISHLIST_CAP - collected, 0);
      throw new Error(
        capLeft > 0
          ? `This wishlist has ₦${capLeft.toLocaleString()} left under its ₦${UNVERIFIED_WISHLIST_CAP.toLocaleString()} collection cap.`
          : "This wishlist has reached its ₦500,000 collection cap until the owner verifies their identity.",
      );
    }
  }

  return { owner, remaining, otherRemaining };
}

/**
 * Where clause matching every completed gift a user has sent — by user_id
 * when they gave signed in, and by email (case-insensitive) for any guest
 * gifts sent from the same address.
 */
export function wishlistGiftDonorFilter(
  userId: string,
  email: string | null | undefined,
): Prisma.wishlist_contributionsWhereInput {
  const byUser: Prisma.wishlist_contributionsWhereInput = { user_id: userId };
  const trimmedEmail = email?.trim();

  return {
    status: "completed",
    ...(trimmedEmail
      ? {
          OR: [
            byUser,
            { email: { equals: trimmedEmail, mode: "insensitive" } },
          ],
        }
      : byUser),
  };
}
