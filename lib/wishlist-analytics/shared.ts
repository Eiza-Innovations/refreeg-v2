/** Cache tag for every wishlist analytics report; invalidate to refresh all screens. */
export const WISHLIST_ANALYTICS_TAG = "wishlist-analytics";

/** Select for a wishlist owner's display fields. Matches the wishlists.user relation shape. */
export const wishlistOwnerSelect = {
  fullName: true,
  username: true,
  email: true,
} as const;

/** Owner label for analytics rows: full name, then username, then email, then a fallback. */
export const wishlistOwnerName = (user: {
  fullName: string | null;
  username: string | null;
  email: string | null;
}) => user.fullName || user.username || user.email || "Unknown owner";
