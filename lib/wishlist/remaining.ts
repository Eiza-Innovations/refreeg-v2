export interface PricedWishlistItem {
  id: string;
  price: number;
  contributed: number;
  funded_at?: string | null;
}

/** Remaining naira needed to complete a single item, floored at 0. */
export function itemRemaining(
  item: Pick<PricedWishlistItem, "price" | "contributed">,
): number {
  return Math.max(Number(item.price) - Number(item.contributed), 0);
}

/**
 * Total remaining naira across every other open item on the same wishlist.
 * Used by the gift sheet so an amount above one item's need is only blocked
 * when the rest of the wishlist has nowhere to route the overflow.
 */
export function otherRemaining(
  items: PricedWishlistItem[],
  excludeItemId: string,
): number {
  let total = 0;
  for (const item of items) {
    if (item.id === excludeItemId || item.funded_at) continue;
    total += itemRemaining(item);
  }
  return total;
}

/**
 * Orders wishlist items for display and carousel previews:
 * 1. Unfunded items first, ordered closest to fully funded (smallest remaining).
 * 2. Fully funded items last, ordered by highest price descending.
 */
export function sortWishlistItemsByProgress<
  T extends {
    price: unknown;
    contributed: unknown;
    funded_at?: Date | string | null;
    sort_order?: number;
  },
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aPrice = Number(a.price);
    const bPrice = Number(b.price);
    const aRemaining = Math.max(aPrice - Number(a.contributed), 0);
    const bRemaining = Math.max(bPrice - Number(b.contributed), 0);
    const aFunded = Boolean(a.funded_at) || aRemaining <= 0;
    const bFunded = Boolean(b.funded_at) || bRemaining <= 0;

    if (aFunded !== bFunded) return aFunded ? 1 : -1;

    if (!aFunded && !bFunded) {
      if (aRemaining !== bRemaining) return aRemaining - bRemaining;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    }

    if (bPrice !== aPrice) return bPrice - aPrice;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });
}
