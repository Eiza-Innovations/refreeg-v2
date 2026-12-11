/**
 * Wishlist commission arithmetic — the single authoritative source for every
 * commission, target and allocation number in the app.
 *
 * Contract (deduction model, supersedes the retired 5% markup):
 * - The 5% commission is a DEDUCTION from the amount creators raise through
 *   their wishlists, NOT a markup on item prices. Donors give toward the item
 *   price; the funding target equals the item price; the creator receives 95%
 *   of what is raised and RefreeG keeps the remaining 5%.
 * - The deduction is NON-RETROACTIVE. Gross contributed before commission
 *   activation (legacy gifts, and markup-era gifts on migrated rows) is exempt
 *   via `legacy_net_baseline` / the materialized budget, so historical
 *   contributions, completed settlements and fully funded items are preserved.
 * - All authoritative money math is integer kobo (naira * 100). Never binary
 *   floating point. Prisma Decimal values are converted to kobo integers here.
 * - Rounding is round-half-up, applied cumulatively against each item's budgets
 *   so repeated gifts reconcile exactly and the final gift consumes the exact
 *   remainder (gross = net + commission holds on every allocation row — this is
 *   DB CHECK-enforced on wishlist_allocations).
 * - Commission applies to wishlists ONLY. Campaign callers pass commission=0 and
 *   get the unchanged breakdown.
 *
 * Pricing versions: 1 = legacy (no commission), 2 = retired markup (targets
 * carried price + 5%; the allocator no longer charges commission on these rows —
 * the migrate-pricing script rewires them to version 3), 3 = deduction.
 *
 * Symbols: P = item price (= funding target), L = exempt legacy gross funding
 * before commission activation, C = deduction commission budget,
 * T = funding target (T = P under the deduction model).
 */

import { Prisma } from "@prisma/client";

/** Commission rate in basis points. 500 bps = 5%. Server-controlled via env. */
export function wishlistCommissionBps(): number {
  const raw = Number(process.env.WISHLIST_COMMISSION_BPS ?? "500");
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(Math.trunc(raw), 10_000);
}

/**
 * Pricing version: 1 = legacy (no commission), 2 = retired markup, 3 = deduction.
 */
export const COMMISSION_PRICING_VERSION = 3 as const;
export const MARKUP_PRICING_VERSION = 2 as const;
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
 * Deduction commission budget C for an item, in kobo.
 *   C = round_half_up(max(P - L, 0) * bps / 10000)
 * L is the exempt legacy gross funding already applied before commission
 * activation, so only the outstanding amount to be raised carries commission.
 * Fully funded legacy items have L = P so C = 0 and retain their history.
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
 * Gross funding target T under the deduction model: the item price itself.
 * The commission is carved out of the creator's share of what is raised, so it
 * no longer inflates what givers are asked to fund.
 */
export function computeFundingTargetKobo(priceKobo: Kobo): Kobo {
  return priceKobo;
}

export interface ItemPricingSnapshot {
  id: string;
  /** Original item price P (kobo). */
  priceKobo: Kobo;
  /** Materialized deduction commission budget C (kobo); 0 for legacy rows. */
  commissionBudgetKobo: Kobo;
  /** Gross funding target T = P (kobo). Falls back to price when null/absent. */
  fundingTargetKobo: Kobo;
  /** Gross contributions already applied (kobo). */
  contributedKobo: Kobo;
  /** Net already allocated from commission-era gifts (kobo). */
  netAllocatedKobo: Kobo;
  /** Commission already collected from commission-era gifts (kobo). */
  commissionCollectedKobo: Kobo;
  /** Exempt legacy gross funding L before commission activation (kobo). */
  legacyNetBaselineKobo: Kobo;
  fundedAt: Date | string | null;
  /** Pricing version: 1 legacy, 2 retired markup, 3 deduction. */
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

/** Creator net budget remaining = (target - commission budget) - net allocated. */
export function netBudgetRemainingKobo(item: ItemPricingSnapshot): Kobo {
  return Math.max(
    effectiveTargetKobo(item) -
      item.commissionBudgetKobo -
      item.netAllocatedKobo,
    0,
  );
}

/** Commission budget remaining = commissionBudget - commissionCollected. */
export function commissionBudgetRemainingKobo(item: ItemPricingSnapshot): Kobo {
  return Math.max(item.commissionBudgetKobo - item.commissionCollectedKobo, 0);
}

/**
 * Allocate a single gross gift `g` against one item's budgets under the
 * deduction model, using the cumulative round-half-up rule so repeated gifts
 * reconcile exactly to the budgets and the final gift consumes the exact
 * remainder with gross = net + commission (DB CHECK-enforced per row).
 *
 * Returns { gross, net, commission } in kobo with gross = net + commission,
 * commission <= commissionBudgetRemaining and net <= netBudgetRemaining.
 *
 * `priorGrossAllocatedKobo` / `priorNetAllocatedKobo` / `priorCommissionAllocatedKobo`
 * are this item's already-allocated totals. The proportional rule is era-relative:
 * commission accrues on the gross raised since the exempt legacy baseline, so a
 * migrated item's historical gifts are never re-charged.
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

  // Legacy and retired-markup rows (pricing_version < 3, or no budget): the
  // whole gross is net and commission is 0 — preserves historical allocation
  // exactly until migrate-pricing rewires the row to the deduction model.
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
  // Creator's remaining share: whatever gross room is left after the remaining
  // commission budget. Deriving net from gross this way keeps gross = net +
  // commission exact on every row, including legacy-baseline items (the prior
  // markup rule returned net = price - priorNet here, which could breach it).
  const netBudgetRemaining = Math.max(
    grossBudget - commissionBudgetRemaining,
    0,
  );

  // If this gift finishes the item's gross budget, consume exact remainders so
  // net + commission reconcile to the budgets with no residue.
  if (gross >= grossBudget) {
    const commission = Math.min(commissionBudgetRemaining, gross);
    return { gross: grossBudget, net: grossBudget - commission, commission };
  }

  // Cumulative round-half-up against the commission-era gross (exempting the
  // legacy baseline), then subtract prior allocations:
  //   commissionDelta = round_half_up((priorEraGross + g) * C / eraTarget) - priorCommission
  const eraGross = Math.max(
    args.priorGrossAllocatedKobo - item.legacyNetBaselineKobo,
    0,
  );
  const eraTarget = Math.max(
    effectiveTargetKobo(item) - item.legacyNetBaselineKobo,
    1,
  );
  const cumulativeCommission = roundHalfUp(
    ((eraGross + gross) * item.commissionBudgetKobo) / eraTarget,
  );
  let commission = Math.max(
    cumulativeCommission - args.priorCommissionAllocatedKobo,
    0,
  );
  // Clamp to the remaining commission budget (rounding can overshoot by 1 kobo)
  // and to this gift (net can never go negative).
  commission = Math.min(commission, commissionBudgetRemaining, gross);
  let net = gross - commission;
  // Clamp net to the creator's remaining share (defensive; should already hold).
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
 * Pricing snapshot a newly-created or unfunded-edited item should store under
 * the deduction model: target = price, budget = round(price * bps). Commission
 * derives from the original price only (never from a prior target), so repeated
 * edits to an unfunded item never compound.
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
    fundingTargetKobo: computeFundingTargetKobo(priceKobo),
    legacyNetBaselineKobo: 0,
  };
}

/**
 * Migration pricing for a legacy (version 1) item with exempt gross funding L
 * already applied:
 *   C = round_half_up(max(P - L, 0) * bps / 10000)   (deducted from new gifts)
 *   T = P
 * Fully funded items (contributed >= price, or funded_at set) keep C = 0, T = P,
 * pricing_version 1: their settlements are complete and must not be re-charged.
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

  // Exempt legacy gross L = min(contributed, price) — commission is deducted
  // only from gifts raised after activation, never from historical funding.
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
    fundingTargetKobo: computeFundingTargetKobo(priceKobo),
    legacyNetBaselineKobo,
    isFullyFunded,
    isOverfunded,
  };
}

/**
 * Migration pricing for a retired markup (version 2) item being rewired to the
 * deduction model. Historical markup-era counters are preserved untouched; the
 * new budget covers only the outstanding amount, so the remaining commission is
 * exactly 5% of what is still to be raised:
 *   C_total = commissionCollected + round_half_up(max(P - contributed, 0) * bps / 10000)
 *   T = P
 * Items whose gross already reached the item price (they were collected toward
 * the inflated markup target) are fully funded under the new target: migration
 * stamps funded_at, reprices the target to P and preserves the counters and
 * pricing_version exactly (`reachedPrice` tells the script to do so). Rows with
 * funded_at already set never reach this function — the script skips them.
 */
export function migrateMarkupItemPricing(args: {
  priceKobo: Kobo;
  contributedKobo: Kobo;
  /** Current materialized markup budget on the row (naira-era kobo). */
  currentCommissionAmountKobo: Kobo;
  commissionCollectedKobo: Kobo;
  currentRateBps: number;
}): {
  pricingVersion: number;
  commissionRateBps: number;
  commissionAmountKobo: Kobo;
  fundingTargetKobo: Kobo;
  legacyNetBaselineKobo: Kobo;
  reachedPrice: boolean;
  isOverfunded: boolean;
} {
  const {
    priceKobo,
    contributedKobo,
    currentCommissionAmountKobo,
    commissionCollectedKobo,
    currentRateBps,
  } = args;
  const reachedPrice = contributedKobo >= priceKobo;
  const isOverfunded = contributedKobo > priceKobo;

  const bps = wishlistCommissionBps();
  if (reachedPrice || !isWishlistCommissionEnabled() || bps <= 0) {
    // The item price is already covered: preserve the markup-era counters,
    // reprice the displayed target to the item price, and let the script stamp
    // funded_at under the deduction version (no further commission can accrue
    // on a funded row, and the allocation gate treats it as fully funded).
    return {
      pricingVersion: COMMISSION_PRICING_VERSION,
      commissionRateBps: currentRateBps,
      commissionAmountKobo: Math.max(
        currentCommissionAmountKobo,
        commissionCollectedKobo,
      ),
      fundingTargetKobo: priceKobo,
      legacyNetBaselineKobo: 0,
      reachedPrice,
      isOverfunded,
    };
  }

  const outstanding = Math.max(priceKobo - contributedKobo, 0);
  const commissionAmountKobo =
    commissionCollectedKobo + roundHalfUp((outstanding * bps) / 10_000);
  return {
    pricingVersion: COMMISSION_PRICING_VERSION,
    commissionRateBps: bps,
    commissionAmountKobo,
    fundingTargetKobo: computeFundingTargetKobo(priceKobo),
    legacyNetBaselineKobo: 0,
    reachedPrice,
    isOverfunded,
  };
}
