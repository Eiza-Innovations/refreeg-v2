import {
  effectiveTargetKobo,
  toKobo,
  koboToNaira,
} from "@/lib/wishlist/commission";

export interface PricedWishlistItem {
  id: string;
  price: number;
  contributed: number;
  funded_at?: string | null;
  /** Gross funding target T = price + commission. Falls back to `price` when absent (legacy). */
  funding_target?: number | null;
}

/**
 * Effective gross funding target for an item, tolerating legacy rows that have
 * no materialized `funding_target` (commission off / pre-migration): falls back
 * to the original `price`, preserving historical behaviour exactly.
 */
export function effectiveTarget(
  item: Pick<PricedWishlistItem, "price" | "funding_target">,
): number {
  const target = Number(item.funding_target);
  if (Number.isFinite(target) && target > 0) return target;
  return Number(item.price);
}

export function itemRemaining(
  item: Pick<PricedWishlistItem, "price" | "contributed" | "funding_target">,
): number {
  const target = effectiveTarget(item);
  return Math.max(target - Number(item.contributed), 0);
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
    funding_target?: unknown;
  },
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aTarget = effectiveTarget({
      price: Number(a.price),
      funding_target:
        a.funding_target != null ? Number(a.funding_target) : null,
    });
    const bTarget = effectiveTarget({
      price: Number(b.price),
      funding_target:
        b.funding_target != null ? Number(b.funding_target) : null,
    });
    const aRemaining = Math.max(aTarget - Number(a.contributed), 0);
    const bRemaining = Math.max(bTarget - Number(b.contributed), 0);
    const aFunded = Boolean(a.funded_at) || aRemaining <= 0;
    const bFunded = Boolean(b.funded_at) || bRemaining <= 0;

    if (aFunded !== bFunded) return aFunded ? 1 : -1;

    if (!aFunded && !bFunded) {
      if (aRemaining !== bRemaining) return aRemaining - bRemaining;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    }

    if (bTarget !== aTarget) return bTarget - aTarget;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });
}

/** Re-export so existing call sites that imported the kobo helper still compile. */
export { effectiveTargetKobo, toKobo, koboToNaira };
