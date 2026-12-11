import { Prisma } from "@prisma/client";
import {
  priceItemForCommission,
  toKobo,
  isWishlistCommissionEnabled,
  wishlistCommissionBps,
  type ItemPricingSnapshot,
  effectiveTargetKobo,
  grossRemainingKobo,
} from "@/lib/wishlist/commission";

/** Display copy for the commission disclosure (deduction model). */
export const COMMISSION_COPY =
  "RefreeG deducts a 5% commission from what this item raises.";

export const COMMISSION_TARGET_UPDATED_NOTICE =
  "We've updated your remaining wishlist funding targets to the item price, and our 5% commission is now deducted from what you raise instead of added to item prices. Contributions already received and fully funded items are unaffected.";

/** Live preview of commission + payout for a price being entered (unfunded item). */
export function previewItemPricing(priceNaira: number): {
  commission: number;
  fundingTarget: number;
  creatorNet: number;
  enabled: boolean;
} {
  if (
    !isWishlistCommissionEnabled() ||
    !Number.isFinite(priceNaira) ||
    priceNaira <= 0
  ) {
    return {
      commission: 0,
      fundingTarget: Number.isFinite(priceNaira) ? priceNaira : 0,
      creatorNet: Number.isFinite(priceNaira) ? priceNaira : 0,
      enabled: false,
    };
  }
  const pricing = priceItemForCommission(toKobo(priceNaira));
  return {
    commission: pricing.commissionAmountKobo / 100,
    fundingTarget: pricing.fundingTargetKobo / 100,
    creatorNet:
      (pricing.fundingTargetKobo - pricing.commissionAmountKobo) / 100,
    enabled: true,
  };
}

/** Effective target naira for a stored item row, tolerating legacy nulls. */
export function itemEffectiveTarget(item: {
  price: number;
  funding_target?: number | null;
}): number {
  const t = Number(item.funding_target);
  if (Number.isFinite(t) && t > 0) return t;
  return Number(item.price);
}

/** Actual commission budget for a stored item (0 for legacy rows). */
export function itemCommissionBudget(item: {
  commission_amount?: number | null;
}): number {
  return Number(item.commission_amount ?? 0);
}

/** Effective creator net already allocated (commission-era) for a stored item. */
export function itemNetAllocated(item: {
  net_allocated?: number | null;
}): number {
  return Number(item.net_allocated ?? 0);
}

/** Whether an item is commission-priced (version 3 deduction with a budget). */
export function isCommissionPricedItem(item: {
  pricing_version?: number | null;
  commission_amount?: number | null;
}): boolean {
  return (
    (item.pricing_version ?? 1) >= 3 && Number(item.commission_amount ?? 0) > 0
  );
}

export {
  isWishlistCommissionEnabled,
  wishlistCommissionBps,
  type ItemPricingSnapshot,
  effectiveTargetKobo,
  grossRemainingKobo,
};

/** Re-export the Prisma Decimal type for callers building snapshots from rows. */
export type { Prisma };
