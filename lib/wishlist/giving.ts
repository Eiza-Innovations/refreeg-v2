import { prisma } from "@/lib/prisma";
import { WISHLIST_KYC_THRESHOLD_NAIRA } from "@/lib/schemas/wishlist.schema";
import {
  quoteOverflowSplit,
  type OverflowQuote,
} from "@/lib/wishlist/overflow";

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
  opts?: { allowOverflowQuote?: boolean },
): Promise<{ owner: WishlistOwnerSnapshot; overflowQuote?: OverflowQuote }> {
  const item = await prisma.wishlist_items.findUnique({
    where: { id: itemId },
    select: {
      price: true,
      contributed: true,
      funded_at: true,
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

  if (item.funded_at || Number(item.contributed) >= Number(item.price)) {
    // Overflow gifting also covers "fully funded while they were paying":
    // the whole amount routes to other open items — but only with the
    // giver's explicit confirmation, and only when they fit.
    if (opts?.allowOverflowQuote) {
      const quote = await quoteOverflowSplit(itemId, amount);
      if (quote && quote.residue === 0) {
        return { owner: item.wishlist.user, overflowQuote: quote };
      }
    }
    throw new Error("This item is already fully funded.");
  }

  const remaining = Number(item.price) - Number(item.contributed);
  if (amount > remaining) {
    // Overflow gifting: the excess can finish other open items on the same
    // wishlist, nearest to fully funded first — but only with the giver's
    // confirmation, and only if the wishlist can absorb it all.
    const quote = await quoteOverflowSplit(itemId, amount);
    if (!opts?.allowOverflowQuote || !quote || quote.residue > 0) {
      if (quote && quote.residue > 0) {
        throw new Error(
          `This item only needs ₦${remaining.toLocaleString()} more and this wishlist can only take ₦${quote.capacity.toLocaleString()} more in total right now.`,
        );
      }
      throw new Error(
        `This item only needs ₦${remaining.toLocaleString()} more.`,
      );
    }
    return { owner: item.wishlist.user, overflowQuote: quote };
  }

  const owner = item.wishlist.user;
  if (!owner.subAccountCode) {
    // Group by parent_reference so a split charge counts once, and include
    // unallocated credit rows (they hold real money on the wishlist).
    const chargeGroups = await prisma.wishlist_contributions.groupBy({
      by: ["parent_reference"],
      _sum: { amount: true },
      where: {
        OR: [
          { item: { wishlist: { user_id: owner.id } } },
          { wishlist: { user_id: owner.id } },
        ],
      },
    });
    const total = chargeGroups.reduce(
      (sum, group) => sum + Number(group._sum.amount ?? 0),
      0,
    );
    if (total + amount > WISHLIST_KYC_THRESHOLD_NAIRA) {
      throw new Error(
        "This wishlist has reached the ₦500,000 collection cap for owners without verified payout details. The owner can reopen giving by finishing verification in Settings.",
      );
    }
  }

  return { owner };
}
