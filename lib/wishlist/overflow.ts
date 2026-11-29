import { prisma } from "@/lib/prisma";
import { itemRemaining } from "@/lib/wishlist/remaining";

/**
 * Overflow gifting: a giver's amount may exceed what their chosen item can
 * still absorb (the item got funded or only needs less while they were
 * paying). The excess is routed to other open items on the SAME wishlist,
 * nearest to fully funded first, so gifts finish items rather than pool up.
 */

export interface OverflowCandidate {
  id: string;
  name: string;
  price: number;
  contributed: number;
}

export interface OverflowPart {
  itemId: string;
  itemName: string;
  amount: number;
}

export interface OverflowQuote {
  parts: OverflowPart[];
  /** What no open item can absorb (initialize refuses in that case). */
  residue: number;
  /** Total room left across the wishlist's open items. */
  capacity: number;
}

export function remainingNeed(item: { price: number; contributed: number }) {
  return itemRemaining(item);
}

/**
 * Pure planner: how `amount` splits across the chosen item and the open
 * candidates. Candidates are taken nearest-to-fully-funded first (smallest
 * remaining need first) so gifts close items out. The target itself is
 * always served first; it never appears among the candidates.
 */
export function buildFillPlan(
  target: { id: string; name: string; price: number; contributed: number },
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
    .sort((a, b) => remainingNeed(a) - remainingNeed(b));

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

/**
 * Quote a split for the initialize flow. Returns null when the chosen item
 * can take the whole amount (no overflow, behave as today).
 */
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
      wishlist_id: true,
    },
  });
  if (!item) return null;
  const target = {
    id: item.id,
    name: item.name,
    price: Number(item.price),
    contributed: Number(item.contributed),
  };
  if (amount <= remainingNeed(target)) return null;

  const candidates = await prisma.wishlist_items.findMany({
    where: { wishlist_id: item.wishlist_id, funded_at: null },
    select: { id: true, name: true, price: true, contributed: true },
  });

  return buildFillPlan(
    target,
    amount,
    candidates.map((candidate) => ({
      ...candidate,
      price: Number(candidate.price),
      contributed: Number(candidate.contributed),
    })),
  );
}

export interface ItemFillResult {
  /** Naira actually accepted (≤ available; the item never overfills). */
  filled: number;
  /** Room the item had before this fill. */
  needBefore: number;
  newlyFunded: boolean;
}

interface RawQueryClient {
  $queryRaw: (
    query: TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<Record<string, unknown>[]>;
}

/**
 * Atomic take: one conditional UPDATE accepts min(available, need) or
 * nothing, so two clashing gifts can never overfill an item — the loser
 * simply gets `filled < available` and spills onward. Runs inside the
 * caller's transaction; `RETURNING` reports what was actually taken.
 */
export async function fillItemUpToNeed(
  tx: RawQueryClient,
  itemId: string,
  available: number,
): Promise<ItemFillResult | null> {
  const rows = await tx.$queryRaw`
    UPDATE "wishlist_items"
    SET contributed = LEAST(price, contributed + ${available}),
        funded_at = CASE
          WHEN contributed + ${available} >= price AND funded_at IS NULL
          THEN now()
          ELSE funded_at
        END
    WHERE id = ${itemId}::uuid AND funded_at IS NULL
    RETURNING
      (LEAST(price, contributed + ${available}) - contributed) AS filled,
      (price - contributed) AS need_before`;

  const row = rows[0];
  if (!row) return null;

  const filled = Number(row.filled);
  const needBefore = Number(row.need_before);
  return {
    filled,
    needBefore,
    newlyFunded: filled > 0 && filled >= needBefore,
  };
}
