export interface PricedWishlistItem {
  id: string;
  price: number;
  contributed: number;
  funded_at?: string | null;
}

export function itemRemaining(
  item: Pick<PricedWishlistItem, "price" | "contributed">,
): number {
  return Math.max(Number(item.price) - Number(item.contributed), 0);
}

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
