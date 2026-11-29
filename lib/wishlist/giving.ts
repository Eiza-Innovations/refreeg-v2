import { prisma } from "@/lib/prisma";
import { WISHLIST_KYC_THRESHOLD_NAIRA } from "@/lib/schemas/wishlist.schema";
import { itemRemaining, otherRemaining } from "@/lib/wishlist/remaining";

export function wishlistGiftDonorFilter(
  userId: string,
  email: string | null | undefined,
): { status: string; OR: Record<string, unknown>[] } {
  return {
    status: "completed",
    OR: [{ user_id: userId }, ...(email ? [{ email, user_id: null }] : [])],
  };
}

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

export async function assertWishlistAcceptingGifts(
  itemId: string,
  amount: number,
): Promise<{
  owner: WishlistOwnerSnapshot;
  remaining: number;
  otherRemaining: number;
}> {
  const item = await prisma.wishlist_items.findUnique({
    where: { id: itemId },
    select: {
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
    throw new Error("This gift is no longer listed on the wishlist.");
  }

  if (item.wishlist.status !== "active") {
    throw new Error(
      "This wishlist is archived, so it is not accepting gifts right now.",
    );
  }

  const owner = item.wishlist.user;
  const remaining = item.funded_at
    ? 0
    : itemRemaining({
        price: Number(item.price),
        contributed: Number(item.contributed),
      });

  // Overflow: an amount above this item's remaining need may spill to other
  // open items on the same wishlist. otherRemaining is the total room left
  // across them. The gift is refused when it exceeds remaining + otherRemaining,
  // so nothing is ever charged that the wishlist cannot absorb.
  const siblings = await prisma.wishlist_items.findMany({
    where: { wishlist_id: item.wishlist_id, funded_at: null },
    select: { id: true, price: true, contributed: true },
  });
  const otherRoom = otherRemaining(
    siblings.map((sibling) => ({
      id: sibling.id,
      price: Number(sibling.price),
      contributed: Number(sibling.contributed),
    })),
    itemId,
  );

  if (amount > remaining + otherRoom) {
    if (remaining <= 0) {
      throw new Error(
        otherRoom > 0
          ? "This item is fully funded. Your gift can only go to other items on this wishlist, and the amount you entered is more than they can take right now."
          : "This item is fully funded.",
      );
    }
    throw new Error(
      otherRoom > 0
        ? `This item only needs ₦${remaining.toLocaleString()} more; the rest can go to other items, but ₦${amount.toLocaleString()} is more than this wishlist can take right now.`
        : `Only ₦${remaining.toLocaleString()} can be given to this item.`,
    );
  }

  if (!owner.subAccountCode) {
    // One contribution row per charge now, so a plain sum is the collected
    // total. Credit rows no longer exist.
    const agg = await prisma.wishlist_contributions.aggregate({
      _sum: { amount: true },
      where: {
        status: "completed",
        item: { wishlist: { user_id: owner.id } },
      },
    });
    const total = Number(agg._sum.amount ?? 0);
    if (total + amount > WISHLIST_KYC_THRESHOLD_NAIRA) {
      throw new Error(
        "This wishlist has reached the ₦500,000 collection cap for owners without verified payout details. The owner can reopen giving by finishing verification in Settings.",
      );
    }
  }

  return { owner, remaining, otherRemaining: otherRoom };
}
