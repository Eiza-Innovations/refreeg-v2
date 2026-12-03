import type { Kpi, TrendPoint } from "@/types/campaign-analytics-types";

/**
 * Internal loader row: a completed contribution with Decimal→number already
 * applied at the Prisma edge. Shared by the overview and top-wishlists loaders.
 */
export type ContributionPoint = {
  amount: number;
  createdAt: Date;
  itemId: string;
};

/** A wishlist ranked by gift activity, for the top-wishlists table and overview preview. */
export type WishlistAnalyticsRow = {
  id: string;
  title: string;
  slug: string;
  owner: string;
  ownerUsername: string;
  status: string;
  isPublic: boolean;
  itemCount: number;
  /** Gift volume received in the reporting period. */
  giftsTotal: number;
  giftsCount: number;
  /** All-time target and raised across the wishlist's items (point-in-time). */
  targetTotal: number;
  raisedTotal: number;
  /** All-time commission collected (commission-era gifts) across items. */
  commissionTotal: number;
  /** All-time creator net allocated (commission-era gifts) across items. */
  netAllocatedTotal: number;
  /** 0..1 share of target reached. */
  progress: number;
  createdAt: string;
};

/** A single item ranked by gift activity in the period. */
export type WishlistItemRow = {
  id: string;
  name: string;
  wishlistTitle: string;
  price: number;
  /** Gross funding target (price + commission); falls back to price for legacy. */
  target: number;
  contributed: number;
  progress: number;
  giftsTotal: number;
  giftsCount: number;
};

/** Overview report: period KPIs (with previous-window compare), a trend series, and previews. */
export type WishlistOverview = {
  giftsTotal: Kpi;
  giftsCount: Kpi;
  avgGift: Kpi;
  fundedItems: Kpi;
  activeWishlists: number;
  totalRaised: number;
  totalTarget: number;
  /** All-time commission collected across wishlist items. */
  totalCommission: number;
  /** All-time creator net allocated across wishlist items. */
  totalNetAllocated: number;
  series: TrendPoint[];
  cohortLabel: string;
  topWishlists: WishlistAnalyticsRow[];
  topItems: WishlistItemRow[];
};
