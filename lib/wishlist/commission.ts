/**
 * Wishlist commission arithmetic — the single authoritative source for every
 * commission, target and allocation number in the app.
 *
 * Contract (from the approved pricing spec):
 * - 5% commission is a MARKUP on top of the original item price, not a 5% cut of
 *   gross gifts. The creator receives the full original price when fully funded.
 * - All authoritative money math is integer kobo (naira * 100). Never binary
 *   floating point. Prisma Decimal values are converted to kobe integers here.
 * - Rounding is round-half-up, applied cumulatively against each item's net and
 *   commission budgets so the final allocation consumes the exact remainder.
 * - Commission applies to wishlists ONLY. Campaign callers pass commission=0 and
 *   get the unchanged breakdown.
 *
 * Symbols match the handoff doc: P = original price, L = eligible legacy net
 * funding before commission activation, C = commission budget, T = gross target.
 */

import { Prisma } from "@prisma/client";

/** Commission rate in basis points. 500 bps = 5%. Server-controlled via env. */
export function wishlistCommissionBps(): number {
  const raw = Number(process.env.WISHLIST_COMMISSION_BPS ?? "500");
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(Math.trunc(raw), 10_000);
}

/** Pricing version: 1 = legacy (no commission), 2 = commission markup. */
export const COMMISSION_PRICING_VERSION = 2 as const;
export const LEGACY_PRICING_VERSION = 1 as const;

/** Whether the server-controlled commission flag is enabled for new quotes. */
export function isWishlistCommissionEnabled(): boolean {
  if (process.env.WISHLIST_COMMISSION_ENABLED === "0") return false;
  if (process.env.WISHLIST_COMMISSION_ENABLED === "false") return false;
  return wishlistCommissionBps() > 0;
}

export type Kobo = number;

/** Convert a Prisma Decimal / number / string naira value to integer kobo. */
export function toKobo(
  naira: Prisma.Decimal | number | string | null | undefined,
): Kobo {
  if (naira === null || naira === undefined) return 0;
  const s = String(naira).trim();
  if (s === "") return 0;
  // Decimal comes through as a string with up to the column scale; round to kobo.
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** Convert integer kobo back to a Prisma.Decimal naira value for storage. */
export function koboToDecimalNaira(kobo: Kobo): Prisma.Decimal {
  return new Prisma.Decimal((kobo / 100).toFixed(2));
}

/** Convert integer kobo to a plain naira number (for display / math). */
export function koboToNaira(kobo: Kobo): number {
  return kobo / 100;
}

/** Round half up to the nearest integer (banker's-free, .5 always away from zero). */
export function roundHalfUp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.sign(value) * Math.round(Math.abs(value));
}

/**
 * Commission budget C for an item.
 *   C = round_half_up(max(P - L, 0) * bps / 10000)   (in kobo)
 * Fully funded legacy items have L = P so C = 0 and retain their historical target.
 */
export function computeCommissionBudgetKobo(
  priceKobo: Kobo,
  legacyNetBaselineKobo: Kobo,
  bps: number = wishlistCommissionBps(),
): Kobo {
  const eligible = Math.max(priceKobo - legacyNetBaselineKobo, 0);
  if (eligible <= 0 || bps <= 0) return 0;
  return roundHalfUp((eligible * bps) / 10_000);
}

/**
 * Gross funding target T = P + C, in kobo.
 * For legacy rows without a materialized target, callers pass commissionKobo=0
 * and receive T = P (unchanged historical behaviour).
 */
export function computeFundingTargetKobo(
  priceKobo: Kobo,
  commissionBudgetKobo: Kobo,
): Kobo {
  return priceKobo + commissionBudgetKobo;
}

export interface ItemPricingSnapshot {
  id: string;
  /** Original item price P (kobo). */
  priceKobo: Kobo;
  /** Materialized commission budget C (kobo); 0 for legacy/fully-funded. */
  commissionBudgetKobo: Kobo;
  /** Gross funding target T = P + C (kobo). Falls back to price when null. */
  fundingTargetKobo: Kobo;
  /** Gross contributions already applied (kobo). */
  contributedKobo: Kobo;
  /** Net already allocated from commission-era gifts (kobo). */
  netAllocatedKobo: Kobo;
  /** Commission already collected from commission-era gifts (kobo). */
  commissionCollectedKobo: Kobo;
  fundedAt: Date | string | null;
  /** Pricing version: 1 legacy, 2 commission. */
  pricingVersion: number;
  sortOrder: number;
}

/** Effective gross target for an item, tolerating legacy nulls. */
export function effectiveTargetKobo(
  item: Pick<ItemPricingSnapshot, "fundingTargetKobo" | "priceKobo">,
): Kobo {
  return item.fundingTargetKobo > 0 ? item.fundingTargetKobo : item.priceKobo;
}

/** Gross remaining capacity on an item (never negative). */
export function grossRemainingKobo(item: ItemPricingSnapshot): Kobo {
  if (item.fundedAt) return 0;
  const remaining = effectiveTargetKobo(item) - item.contributedKobo;
  return Math.max(remaining, 0);
}

/** Net budget remaining = price - legacyBaseline - netAllocated. */
export function netBudgetRemainingKobo(item: ItemPricingSnapshot): Kobo {
  return Math.max(
    item.priceKobo -
      item.netAllocatedKobo -
      (item.pricingVersion >= COMMISSION_PRICING_VERSION ? 0 : 0),
    0,
  );
}

/** Commission budget remaining = commissionBudget - commissionCollected. */
export function commissionBudgetRemainingKobo(item: ItemPricingSnapshot): Kobo {
  return Math.max(item.commissionBudgetKobo - item.commissionCollectedKobo, 0);
}

/**
 * Allocate a single gross gift `g` against one item's budgets, using the
 * cumulative round-half-up rule so repeated gifts reconcile exactly to the
 * budgets and the final gift consumes the exact remainder.
 *
 * Returns { gross, net, commission } in kobo with gross = net + commission,
 * net <= netBudgetRemaining, commission <= commissionBudgetRemaining,
 * and (net + commission) <= grossRemaining.
 *
 * `priorGrossAllocated` / `priorNetAllocated` / `priorCommissionAllocated` are
 * this item's already-allocated totals from previous gifts in this pricing epoch.
 */
export function allocateGiftToItem(args: {
  grossGiftKobo: Kobo;
  item: ItemPricingSnapshot;
  priorGrossAllocatedKobo: Kobo;
  priorNetAllocatedKobo: Kobo;
  priorCommissionAllocatedKobo: Kobo;
}): { gross: Kobo; net: Kobo; commission: Kobo } {
  const { item, grossGiftKobo } = args;

  const grossRemaining = grossRemainingKobo(item);
  // Clamp the gift to remaining capacity (overflow planner already enforces this,
  // but allocation must never overshoot budgets even on a stale quote).
  const gross = Math.max(Math.min(grossGiftKobo, grossRemaining), 0);
  if (gross <= 0) return { gross: 0, net: 0, commission: 0 };

  // For legacy items (pricing_version 1, no commission budget), the whole gross
  // is net and commission is 0 — preserves historical allocation exactly.
  if (
    item.pricingVersion < COMMISSION_PRICING_VERSION ||
    item.commissionBudgetKobo <= 0
  ) {
    return { gross, net: gross, commission: 0 };
  }

  const grossBudget = effectiveTargetKobo(item) - args.priorGrossAllocatedKobo; // remaining gross budget after prior gifts
  const commissionBudgetRemaining = Math.max(
    item.commissionBudgetKobo - args.priorCommissionAllocatedKobo,
    0,
  );
  const netBudgetRemaining = Math.max(
    item.priceKobo - args.priorNetAllocatedKobo,
    0,
  );

  // If this gift finishes the item's gross budget, consume exact remainders so
  // net + commission reconcile to the budgets with no residue.
  if (gross >= grossBudget) {
    return {
      gross: grossBudget,
      net: netBudgetRemaining,
      commission: commissionBudgetRemaining,
    };
  }

  // Cumulative round-half-up against the FULL item budget (not the remainder),
  // then subtract prior allocations — this is the rule from the handoff:
  //   commissionDelta = round_half_up((priorGross + g) * C / T) - priorCommission
  const totalTarget = effectiveTargetKobo(item);
  const cumulativeCommission = roundHalfUp(
    ((args.priorGrossAllocatedKobo + gross) * item.commissionBudgetKobo) /
      totalTarget,
  );
  let commission = Math.max(
    cumulativeCommission - args.priorCommissionAllocatedKobo,
    0,
  );
  // Clamp to the remaining commission budget (rounding can overshoot by 1 kobo).
  if (commission > commissionBudgetRemaining)
    commission = commissionBudgetRemaining;
  let net = gross - commission;
  // Clamp net to remaining net budget (defensive; should already hold).
  if (net > netBudgetRemaining) {
    net = netBudgetRemaining;
    commission = gross - net;
  }
  if (net < 0) net = 0;
  // Final invariant: gross = net + commission exactly.
  return { gross, net, commission: gross - net };
}

export interface AllocationPart {
  itemId: string;
  itemName: string;
  gross: Kobo;
  net: Kobo;
  commission: Kobo;
}

export interface PaymentAllocation {
  parts: AllocationPart[];
  /** Sum of part gross (== the requested gift, or less if capacity capped). */
  grossTotal: Kobo;
  /** Sum of part net (creator allocation). */
  netTotal: Kobo;
  /** Sum of part commission (RefreeG commission share). */
  commissionTotal: Kobo;
  /** Gross that could not be allocated (wishlist filled up); 0 on a valid quote. */
  residue: Kobo;
  /** Total gross capacity across the wishlist at quote time. */
  capacity: Kobo;
}

/**
 * Build the overflow fill plan AND the per-item net/commission allocation for a
 * single gross gift across a wishlist's open items.
 *
 * Fill order matches the existing user-approved overflow behaviour: the chosen
 * target item first, then other open items by smallest gross remaining, with a
 * deterministic tie-breaker on (grossRemaining asc, sortOrder asc, id asc).
 *
 * `targetItemId` is the item the giver chose; pass null to use fill-order only.
 */
export function allocatePaymentAcrossItems(args: {
  targetItemId: string | null;
  grossGiftKobo: Kobo;
  items: ItemPricingSnapshot[];
}): PaymentAllocation {
  const { targetItemId, grossGiftKobo, items } = args;

  const open = items.filter(
    (item) => !item.fundedAt && grossRemainingKobo(item) > 0,
  );

  // Deterministic overflow ordering: target first, then smallest gross remaining.
  const ranked = [...open].sort((a, b) => {
    if (targetItemId) {
      if (a.id === targetItemId && b.id !== targetItemId) return -1;
      if (b.id === targetItemId && a.id !== targetItemId) return 1;
    }
    const aRem = grossRemainingKobo(a);
    const bRem = grossRemainingKobo(b);
    if (aRem !== bRem) return aRem - bRem;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const parts: AllocationPart[] = [];
  let leftover = Math.max(grossGiftKobo, 0);
  let grossTotal = 0;
  let netTotal = 0;
  let commissionTotal = 0;

  for (const item of ranked) {
    if (leftover <= 0) break;
    // Per-item cumulative allocation starts from the item's already-allocated totals.
    const priorGross = item.contributedKobo;
    const priorNet = item.netAllocatedKobo;
    const priorCommission = item.commissionCollectedKobo;

    const allocated = allocateGiftToItem({
      grossGiftKobo: leftover,
      item,
      priorGrossAllocatedKobo: priorGross,
      priorNetAllocatedKobo: priorNet,
      priorCommissionAllocatedKobo: priorCommission,
    });

    if (allocated.gross <= 0) continue;

    parts.push({
      itemId: item.id,
      // `name` is resolved by the caller from the DB row; arithmetic stays pure.
      itemName: "",
      gross: allocated.gross,
      net: allocated.net,
      commission: allocated.commission,
    });
    leftover -= allocated.gross;
    grossTotal += allocated.gross;
    netTotal += allocated.net;
    commissionTotal += allocated.commission;
  }

  const capacity = ranked.reduce(
    (sum, item) => sum + grossRemainingKobo(item),
    0,
  );

  return {
    parts,
    grossTotal,
    netTotal,
    commissionTotal,
    residue: Math.max(grossGiftKobo - grossTotal, 0),
    capacity,
  };
}

/**
 * Pricing snapshot a newly-created or unfunded-edited item should store.
 * Commission is computed from the original price only (never from a prior
 * funding_target), so repeated edits to an unfunded item never compound.
 */
export function priceItemForCommission(priceKobo: Kobo): {
  pricingVersion: number;
  commissionRateBps: number;
  commissionAmountKobo: Kobo;
  fundingTargetKobo: Kobo;
  legacyNetBaselineKobo: Kobo;
} {
  const bps = wishlistCommissionBps();
  const enabled = isWishlistCommissionEnabled();
  if (!enabled || bps <= 0) {
    // Flag off / no rate: behave exactly as legacy. Target = price, no commission.
    return {
      pricingVersion: LEGACY_PRICING_VERSION,
      commissionRateBps: 0,
      commissionAmountKobo: 0,
      fundingTargetKobo: priceKobo,
      legacyNetBaselineKobo: 0,
    };
  }
  const commissionAmountKobo = computeCommissionBudgetKobo(priceKobo, 0, bps);
  return {
    pricingVersion: COMMISSION_PRICING_VERSION,
    commissionRateBps: bps,
    commissionAmountKobo,
    fundingTargetKobo: computeFundingTargetKobo(
      priceKobo,
      commissionAmountKobo,
    ),
    legacyNetBaselineKobo: 0,
  };
}

/**
 * Migration pricing for a legacy item with eligible net funding L already applied.
 *   C = round_half_up(max(P - L, 0) * bps / 10000)
 *   T = P + C
 * Fully funded items (contributed >= price, or funded_at set) keep C = 0, T = price.
 * Overfunded historical anomalies are preserved (not truncated); callers flag them.
 */
export function migrateLegacyItemPricing(args: {
  priceKobo: Kobo;
  contributedKobo: Kobo;
  fundedAt: Date | string | null;
}): {
  pricingVersion: number;
  commissionRateBps: number;
  commissionAmountKobo: Kobo;
  fundingTargetKobo: Kobo;
  legacyNetBaselineKobo: Kobo;
  isFullyFunded: boolean;
  isOverfunded: boolean;
} {
  const { priceKobo, contributedKobo, fundedAt } = args;
  const isFullyFunded = Boolean(fundedAt) || contributedKobo >= priceKobo;
  const isOverfunded = contributedKobo > priceKobo;

  const bps = wishlistCommissionBps();
  if (!isWishlistCommissionEnabled() || bps <= 0 || isFullyFunded) {
    // Legacy unchanged: no commission, target stays the original price.
    return {
      pricingVersion: LEGACY_PRICING_VERSION,
      commissionRateBps: 0,
      commissionAmountKobo: 0,
      fundingTargetKobo: priceKobo,
      legacyNetBaselineKobo: isFullyFunded ? priceKobo : 0,
      isFullyFunded,
      isOverfunded,
    };
  }

  // Eligible legacy net L = min(contributed, price) — commission only on the
  // outstanding original price, never on historical overfunding.
  const legacyNetBaselineKobo = Math.min(contributedKobo, priceKobo);
  const commissionAmountKobo = computeCommissionBudgetKobo(
    priceKobo,
    legacyNetBaselineKobo,
    bps,
  );
  return {
    pricingVersion: COMMISSION_PRICING_VERSION,
    commissionRateBps: bps,
    commissionAmountKobo,
    fundingTargetKobo: computeFundingTargetKobo(
      priceKobo,
      commissionAmountKobo,
    ),
    legacyNetBaselineKobo,
    isFullyFunded,
    isOverfunded,
  };
}
