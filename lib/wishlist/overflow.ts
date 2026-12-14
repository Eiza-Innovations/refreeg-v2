import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { itemRemaining, effectiveTarget } from "@/lib/wishlist/remaining";
import {
  toKobo,
  koboToDecimalNaira,
  allocatePaymentAcrossItems,
  type ItemPricingSnapshot,
  type AllocationPart,
  COMMISSION_PRICING_VERSION,
} from "@/lib/wishlist/commission";

export interface OverflowCandidate {
  id: string;
  name: string;
  price: number;
  contributed: number;
  /** Gross funding target; falls back to `price` when absent (legacy). */
  funding_target?: number | null;
  sort_order?: number;
}

export interface OverflowPart {
  itemId: string;
  itemName: string;
  amount: number;
}

export interface OverflowQuote {
  parts: OverflowPart[];
  residue: number;
  capacity: number;
}

export function remainingNeed(item: {
  price: number;
  contributed: number;
  funding_target?: number | null;
}) {
  return itemRemaining(item);
}

/**
 * Target-first fill plan: the chosen item takes what it can, then the excess
 * spills to the items nearest fully funded first (smallest gross remaining),
 * with a deterministic tie-breaker. Uses the gross funding target so commission
 * is included in capacity and progress.
 */
export function buildFillPlan(
  target: {
    id: string;
    name: string;
    price: number;
    contributed: number;
    funding_target?: number | null;
    sort_order?: number;
  },
  amount: number,
  candidates: OverflowCandidate[],
): OverflowQuote {
  const parts: OverflowPart[] = [];
  let leftover = Math.max(amount, 0);

  const primaryTake = Math.min(leftover, remainingNeed(target));
  if (primaryTake > 0) {
    parts.push({
      itemId: target.id,
      itemName: target.name,
      amount: primaryTake,
    });
    leftover -= primaryTake;
  }

  const spill = candidates
    .filter((item) => item.id !== target.id && remainingNeed(item) > 0)
    .sort((a, b) => {
      const aRem = remainingNeed(a);
      const bRem = remainingNeed(b);
      if (aRem !== bRem) return aRem - bRem;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    });

  for (const candidate of spill) {
    if (leftover <= 0) break;
    const take = Math.min(leftover, remainingNeed(candidate));
    parts.push({
      itemId: candidate.id,
      itemName: candidate.name,
      amount: take,
    });
    leftover -= take;
  }

  const capacity =
    remainingNeed(target) +
    spill.reduce((sum, item) => sum + remainingNeed(item), 0);

  return { parts, residue: leftover, capacity };
}

export async function quoteOverflowSplit(
  itemId: string,
  amount: number,
): Promise<OverflowQuote | null> {
  const item = await prisma.wishlist_items.findUnique({
    where: { id: itemId },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      funding_target: true,
      sort_order: true,
      wishlist_id: true,
    },
  });
  if (!item) return null;
  const target = {
    id: item.id,
    name: item.name,
    price: Number(item.price),
    contributed: Number(item.contributed),
    funding_target: item.funding_target ? Number(item.funding_target) : null,
    sort_order: item.sort_order,
  };
  if (amount <= remainingNeed(target)) return null;

  const candidates = await prisma.wishlist_items.findMany({
    where: { wishlist_id: item.wishlist_id, funded_at: null },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      funding_target: true,
      sort_order: true,
    },
  });

  return buildFillPlan(
    target,
    amount,
    candidates.map((candidate) => ({
      ...candidate,
      price: Number(candidate.price),
      contributed: Number(candidate.contributed),
      funding_target: candidate.funding_target
        ? Number(candidate.funding_target)
        : null,
    })),
  );
}

/** Shape of a locked item row read inside the finalize transaction. */
export interface LockedItemRow {
  id: string;
  name: string;
  price: Prisma.Decimal;
  contributed: Prisma.Decimal;
  funded_at: Date | null;
  funding_target: Prisma.Decimal | null;
  commission_amount: Prisma.Decimal;
  net_allocated: Prisma.Decimal;
  commission_collected: Prisma.Decimal;
  legacy_net_baseline: Prisma.Decimal;
  pricing_version: number | null;
  sort_order: number;
  wishlist_id: string;
}

/**
 * Lock the target item and its open siblings with `SELECT ... FOR UPDATE` so
 * concurrent final gifts serialize. Returns the rows for allocation math.
 * The transaction is held only across DB calls, never across provider calls.
 */
export async function lockWishlistItemsForAllocation(
  tx: Prisma.TransactionClient,
  wishlistId: string,
): Promise<LockedItemRow[]> {
  const rows = await tx.$queryRaw<LockedItemRow[]>`
    SELECT id, name, price, contributed, funded_at, funding_target,
           commission_amount, net_allocated, commission_collected,
           legacy_net_baseline, pricing_version, sort_order, wishlist_id
    FROM "wishlist_items"
    WHERE wishlist_id = ${wishlistId}::uuid AND funded_at IS NULL
    ORDER BY sort_order ASC
    FOR UPDATE`;
  return rows;
}

function toSnapshot(row: LockedItemRow): ItemPricingSnapshot {
  return {
    id: row.id,
    priceKobo: toKobo(row.price),
    commissionBudgetKobo: toKobo(row.commission_amount),
    fundingTargetKobo: row.funding_target
      ? toKobo(row.funding_target)
      : toKobo(row.price),
    contributedKobo: toKobo(row.contributed),
    netAllocatedKobo: toKobo(row.net_allocated),
    commissionCollectedKobo: toKobo(row.commission_collected),
    legacyNetBaselineKobo: toKobo(row.legacy_net_baseline),
    fundedAt: row.funded_at,
    pricingVersion: row.pricing_version ?? 1,
    sortOrder: row.sort_order,
  };
}

export interface SettledAllocation {
  parts: (AllocationPart & { itemName: string; newlyFunded: boolean })[];
  grossTotal: number;
  netTotal: number;
  commissionTotal: number;
  residue: number;
}

/**
 * Compute the authoritative allocation for a settled gross gift against the
 * LOCKED current item rows, then write immutable `wishlist_allocations` rows and
 * update each item's `contributed`, `net_allocated`, `commission_collected` and
 * `funded_at` with a guarded conditional UPDATE (atomic, no overshoot).
 *
 * `targetItemId` is the giver's chosen item; the plan fills it first then spills.
 * Returns the settled parts (with item names) and totals for ledger + emails.
 */
export async function applyAllocationLedger(args: {
  tx: Prisma.TransactionClient;
  contributionId: string;
  wishlistId: string;
  targetItemId: string;
  grossGiftNaira: number;
  pricingVersion: number;
}): Promise<SettledAllocation> {
  const { tx, contributionId, wishlistId, targetItemId, grossGiftNaira } = args;

  const locked = await lockWishlistItemsForAllocation(tx, wishlistId);
  const snapshots = locked.map(toSnapshot);
  const byName = new Map(locked.map((row) => [row.id, row.name]));

  const plan = allocatePaymentAcrossItems({
    targetItemId,
    grossGiftKobo: toKobo(grossGiftNaira),
    items: snapshots,
  });

  const parts: (AllocationPart & {
    itemName: string;
    newlyFunded: boolean;
    gross: number;
    net: number;
    commission: number;
  })[] = [];

  for (const part of plan.parts) {
    const item = locked.find((row) => row.id === part.itemId);
    if (!item) continue;

    // Immutable allocation row: gross = net + commission (CHECK-enforced).
    await tx.wishlist_allocations.create({
      data: {
        contribution_id: contributionId,
        item_id: part.itemId,
        gross: koboToDecimalNaira(part.gross),
        net: koboToDecimalNaira(part.net),
        commission: koboToDecimalNaira(part.commission),
        pricing_version: args.pricingVersion,
      },
    });

    // Guarded atomic increment: only applies while the item still has room,
    // so a concurrent gift that filled it between lock and update is a no-op
    // here (the lock serializes, but the guard is defence in depth).
    const target = item.funding_target
      ? toKobo(item.funding_target)
      : toKobo(item.price);
    const contributedBefore = toKobo(item.contributed);
    const newlyFunded = contributedBefore + part.gross >= target;

    await tx.wishlist_items.updateMany({
      where: { id: part.itemId, funded_at: null },
      data: {
        contributed: { increment: koboToDecimalNaira(part.gross) },
        net_allocated: { increment: koboToDecimalNaira(part.net) },
        commission_collected: {
          increment: koboToDecimalNaira(part.commission),
        },
        ...(newlyFunded ? { funded_at: new Date() } : {}),
      },
    });

    // Surface naira amounts to callers (emails, ledger) — kobo stays internal
    // to the arithmetic library.
    parts.push({
      itemId: part.itemId,
      itemName: byName.get(part.itemId) ?? "",
      gross: part.gross / 100,
      net: part.net / 100,
      commission: part.commission / 100,
      newlyFunded,
    });
  }

  return {
    parts,
    grossTotal: plan.grossTotal / 100,
    netTotal: plan.netTotal / 100,
    commissionTotal: plan.commissionTotal / 100,
    residue: plan.residue / 100,
  };
}

/** Whether an item is commission-priced (version 2 with a budget). */
export function isCommissionPriced(row: {
  pricing_version?: number | null;
}): boolean {
  return (row.pricing_version ?? 1) >= COMMISSION_PRICING_VERSION;
}

/** Effective target naira for a raw DB row (Decimal or number). */
export function rowEffectiveTarget(row: {
  price: Prisma.Decimal | number;
  funding_target: Prisma.Decimal | number | null;
}): number {
  if (row.funding_target != null) {
    const t = Number(row.funding_target);
    if (Number.isFinite(t) && t > 0) return t;
  }
  return Number(row.price);
}
