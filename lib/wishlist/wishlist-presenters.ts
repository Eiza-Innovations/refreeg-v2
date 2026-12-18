import { resolvePublicDisplayName } from "@/lib/users/display-name";
import { pickPreviewImages, toIso } from "@/lib/wishlist/mappers";
import { wishlistSharePath } from "@/lib/wishlist/payout";
import { sortWishlistItemsByProgress } from "@/lib/wishlist/remaining";
import type {
  PublicWishlistSummarySource,
  ResolveGiverDisplayInput,
  WishlistContributionRow,
  WishlistContributor,
  WishlistGiftContributionRow,
  WishlistGiftEntry,
} from "@/types/wishlist-types";

export const publicUserSelect = {
  displayName: true,
  fullName: true,
  username: true,
  donationPreference: true,
} as const;

export const contributionRowSelect = {
  id: true,
  amount: true,
  name: true,
  message: true,
  is_anonymous: true,
  created_at: true,
  user_id: true,
  user: { select: publicUserSelect },
  item: { select: { name: true } },
} as const;

/** Resolves the public giver label, respecting donation anonymity settings. */
export function resolveGiverDisplayName(row: ResolveGiverDisplayInput): {
  isAnonymous: boolean;
  name: string;
} {
  const isAnonymous =
    Boolean(row.is_anonymous) || row.user?.donationPreference === "anonymous";
  const name = isAnonymous
    ? "Anonymous"
    : row.user_id && row.user
      ? resolvePublicDisplayName(row.user, row.name || "A giver")
      : row.name || "A giver";
  return { isAnonymous, name };
}

export function mapContributionRowsToContributors(
  rows: WishlistContributionRow[],
): WishlistContributor[] {
  return rows.flatMap((row) => {
    if (!row.item) return [];
    const { isAnonymous, name } = resolveGiverDisplayName(row);
    return [
      {
        id: row.id,
        itemName: row.item.name,
        amount: Number(row.amount),
        name,
        message: row.message,
        isAnonymous,
        createdAt: toIso(row.created_at),
      },
    ];
  });
}

export function buildPublicWishlistSummary(w: PublicWishlistSummarySource) {
  const sortedItems = sortWishlistItemsByProgress(w.items);
  const itemEffectiveTarget = (i: (typeof w.items)[number]) => {
    const t = i.funding_target != null ? Number(i.funding_target) : NaN;
    return Number.isFinite(t) && t > 0 ? t : Number(i.price);
  };
  return {
    id: w.id,
    title: w.title,
    slug: w.slug,
    created_at: toIso(w.created_at),
    item_count: sortedItems.length,
    funded_count: sortedItems.filter((i) => i.funded_at).length,
    contributed_total: sortedItems.reduce(
      (sum, i) => sum + Number(i.contributed),
      0,
    ),
    target_total: sortedItems.reduce(
      (sum, i) => sum + itemEffectiveTarget(i),
      0,
    ),
    commission_total: sortedItems.reduce(
      (sum, i) => sum + Number(i.commission_amount ?? 0),
      0,
    ),
    net_allocated_total: sortedItems.reduce(
      (sum, i) => sum + Number(i.net_allocated ?? 0),
      0,
    ),
    preview_images: pickPreviewImages(sortedItems),
  };
}

export function buildGiftEntryFromContributionRow(
  row: WishlistGiftContributionRow,
): WishlistGiftEntry | null {
  if (!row.item) return null;
  const { isAnonymous, name } = resolveGiverDisplayName(row);
  return {
    id: row.id,
    itemName: row.item.name,
    wishlistTitle: row.item.wishlist.title,
    wishlistPath: wishlistSharePath(
      row.item.wishlist.user.username,
      row.item.wishlist.slug,
    ),
    amount: Number(row.amount),
    giverName: name,
    isAnonymous,
    createdAt: toIso(row.created_at),
  };
}
