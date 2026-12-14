import type { AllocationPart } from "@/lib/wishlist/commission";

export interface Wishlist {
  id: string;
  user_id: string;
  title: string;
  slug: string;
  message: string | null;
  status: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface WishlistItem {
  id: string;
  wishlist_id: string;
  name: string;
  price: number;
  contributed: number;
  note: string | null;
  image_url?: string | null;
  sort_order: number;
  funded_at: string | null;
  created_at: string;
  updated_at: string;
  /** Commission pricing version: 1 = legacy (no commission), 2 = retired markup, 3 = deduction. */
  pricing_version?: number | null;
  /** Commission rate in basis points (500 = 5%). 0 for legacy/fully-funded. */
  commission_rate_bps?: number | null;
  /** Materialized deduction commission budget C (naira). 0 for legacy rows. */
  commission_amount?: number | null;
  /** Gross funding target T (naira); equals `price` under the deduction model. Null on legacy rows; readers fall back to `price`. */
  funding_target?: number | null;
  /** Exempt legacy gross funding L before commission activation (naira). */
  legacy_net_baseline?: number | null;
  /** Creator net allocated from commission-era gifts (expected, naira). */
  net_allocated?: number | null;
  /** Commission collected from commission-era gifts (naira). */
  commission_collected?: number | null;
}

export interface WishlistContribution {
  id: string;
  item_id: string;
  user_id: string | null;
  amount: number;
  name: string | null;
  email: string;
  message: string | null;
  is_anonymous: boolean;
  status: string;
  paystack_reference: string | null;
  payment_provider: string;
  created_at: string;
  /** Commission-era payment ledger (nullable for legacy rows). */
  owner_user_id?: string | null;
  wishlist_id?: string | null;
  creator_net?: number | null;
  commission?: number | null;
  service_fee?: number | null;
  quoted_processor_fee?: number | null;
  actual_processor_fee?: number | null;
  total_charged?: number | null;
  pricing_version?: number | null;
  destination_snapshot?: string | null;
  settlement_flagged?: boolean | null;
}

export interface WishlistWithItems extends Wishlist {
  items: WishlistItem[];
}

export type WishlistOwnerPayoutState = "ready" | "kyc_pending" | "bank_missing";

export interface WishlistContributor {
  id: string;
  itemName: string;
  amount: number;
  name: string | null;
  message: string | null;
  isAnonymous: boolean;
  createdAt: string | null;
}

export interface WishlistContributionData {
  amount: number;
  name?: string;
  email: string;
  message?: string;
  isAnonymous: boolean;
}

export interface WishlistGiftSummary {
  itemName: string;
  amount: number;
  giverName: string;
  wishlistTitle: string;
  sharePath: string | null;
  createdAt: string | null;
  /** Overflow gifting: the other items the same charge finished funding. */
  splits?: { itemName: string; amount: number }[];
}

/** How one charge would be shared across open wishlist items. */
export interface OverflowSplitQuote {
  parts: { itemId: string; itemName: string; amount: number }[];
  residue: number;
  capacity: number;
}

export interface PublicWishlistSummary {
  id: string;
  title: string;
  slug: string;
  created_at: string | null;
  item_count: number;
  funded_count: number;
  contributed_total: number;
  target_total: number;
  /** Sum of materialized commission budgets across items (wishlist commission revenue potential). */
  commission_total: number;
  /** Sum of creator net allocated from commission-era gifts (expected, not settled). */
  net_allocated_total: number;
  preview_images: string[];
}

/** Public, active wishlist for the /wishlist landing carousel. */
export interface DiscoverableWishlist extends PublicWishlistSummary {
  ownerUsername: string;
  ownerName: string | null;
}

export interface WishlistGiftAttempt {
  email: string;
  giverName: string;
  itemName: string;
  wishlistTitle: string;
  wishlistUrl: string;
  attemptedAt: string;
}

export interface WishlistGiftEntry {
  id: string;
  itemName: string;
  wishlistTitle: string;
  wishlistPath: string | null;
  amount: number;
  giverName: string | null;
  isAnonymous: boolean;
  createdAt: string | null;
}

export interface WishlistOwnerSnapshot {
  id: string;
  fullName: string | null;
  username: string | null;
  email: string | null;
  phone?: string | null;
  subAccountCode: string | null;
  flutterwaveSubAccountId: string | null;
  accountNumber: string | null;
  bankName: string | null;
}
/** Quoted allocation used for the provider split and payment intent. */
export interface WishlistGiftQuote {
  parts: (AllocationPart & { itemName: string })[];
  grossTotal: number;
  netTotal: number;
  commissionTotal: number;
  residue: number;
  capacity: number;
  wishlistId: string;
  targetItemId: string;
  /** Pricing-era snapshot of the target item (1 legacy, 2 retired markup, 3 deduction). */
  pricingVersion: number;
}
