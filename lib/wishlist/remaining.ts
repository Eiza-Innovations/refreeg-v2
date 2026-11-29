/**
 * Shared, pure helpers for the wishlist gift cap. Used by the gift UI and the
 * server (initialize route + recording guard) so the two never drift on what
 * "remaining" means. No Prisma import, so it is safe to import from a client
 * component.
 */

/** What an item can still accept. Never negative. */
export function itemRemaining(item: {
  price: number;
  contributed: number;
}): number {
  return Math.max(Number(item.price) - Number(item.contributed), 0);
}

/**
 * Total room left across every OTHER item on the same wishlist: the items an
 * overflow gift could spill into. The chosen item is excluded; items that are
 * already full contribute zero, so the sum is "where remaining > 0" by
 * construction.
 */
export function otherRemaining(
  items: { id: string; price: number; contributed: number }[],
  itemId: string,
): number {
  return items
    .filter((item) => item.id !== itemId)
    .reduce((sum, item) => sum + itemRemaining(item), 0);
}
