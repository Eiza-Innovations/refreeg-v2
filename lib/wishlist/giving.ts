import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { WISHLIST_CONTRIBUTION_MIN } from "@/lib/schemas/wishlist.schema";
import { buildFillPlan } from "@/lib/wishlist/overflow";
import {
  allocatePaymentAcrossItems,
  toKobo,
  type ItemPricingSnapshot,
} from "@/lib/wishlist/commission";
import type {
  WishlistGiftQuote,
  WishlistOwnerSnapshot,
} from "@/types/wishlist-types";

export const UNVERIFIED_WISHLIST_CAP = 500_000;

/** Domain error safe to surface to clients when a wishlist gift cannot be accepted. */
export class WishlistGiftBlockedError extends Error {}

export async function assertWishlistAcceptingGifts(
  wishlistItemId: string,
  amount: number,
  viewerId?: string | null,
): Promise<{
  owner: WishlistOwnerSnapshot;
  remaining: number;
  otherRemaining: number;
  quote: WishlistGiftQuote;
}> {
  const item = await prisma.wishlist_items.findUnique({
    where: { id: wishlistItemId },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      funded_at: true,
      funding_target: true,
      commission_amount: true,
      net_allocated: true,
      commission_collected: true,
      pricing_version: true,
      legacy_net_baseline: true,
      sort_order: true,
      wishlist_id: true,
      wishlist: {
        select: {
          status: true,
          is_public: true,
          deleted_at: true,
          user: {
            select: {
              id: true,
              fullName: true,
              username: true,
              email: true,
              phone: true,
              subAccountCode: true,
              flutterwaveSubAccountId: true,
              accountNumber: true,
              bankName: true,
              payoutCountry: true,
            },
          },
        },
      },
    },
  });

  if (!item) {
    throw new WishlistGiftBlockedError(
      "This wishlist item is no longer listed.",
    );
  }

  if (
    item.wishlist.deleted_at ||
    (viewerId !== undefined &&
      !item.wishlist.is_public &&
      viewerId !== item.wishlist.user.id)
  ) {
    throw new WishlistGiftBlockedError("Wishlist not found.");
  }

  if (item.wishlist.status !== "active") {
    throw new WishlistGiftBlockedError(
      "This wishlist is archived, so giving is paused.",
    );
  }

  const targetNaira = item.funding_target
    ? Number(item.funding_target)
    : Number(item.price);
  const remaining = Math.max(targetNaira - Number(item.contributed), 0);

  if (item.funded_at || remaining <= 0) {
    throw new WishlistGiftBlockedError(
      "This item is fully funded, kindly pick another",
    );
  }

  const openItems = await prisma.wishlist_items.findMany({
    where: { wishlist_id: item.wishlist_id, funded_at: null },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      funding_target: true,
      commission_amount: true,
      net_allocated: true,
      commission_collected: true,
      pricing_version: true,
      legacy_net_baseline: true,
      sort_order: true,
    },
  });

  const otherRemaining = openItems.reduce((sum, other) => {
    if (other.id === item.id) return sum;
    const otherTarget = other.funding_target
      ? Number(other.funding_target)
      : Number(other.price);
    return sum + Math.max(otherTarget - Number(other.contributed), 0);
  }, 0);

  if (remaining < WISHLIST_CONTRIBUTION_MIN && otherRemaining <= 0) {
    throw new WishlistGiftBlockedError(
      "This item is fully funded, kindly pick another",
    );
  }

  const plan = buildFillPlan(
    {
      id: item.id,
      name: item.name,
      price: Number(item.price),
      contributed: Number(item.contributed),
      funding_target: item.funding_target ? Number(item.funding_target) : null,
      sort_order: item.sort_order,
    },
    amount,
    openItems.map((other) => ({
      id: other.id,
      name: other.name,
      price: Number(other.price),
      contributed: Number(other.contributed),
      funding_target: other.funding_target
        ? Number(other.funding_target)
        : null,
      sort_order: other.sort_order,
    })),
  );

  if (plan.residue > 0) {
    throw new WishlistGiftBlockedError(
      otherRemaining > 0
        ? `This item only needs ₦${remaining.toLocaleString()} more; the rest can go to other items, but ₦${amount.toLocaleString()} is more than this wishlist can take right now.`
        : `Only ₦${remaining.toLocaleString()} can be given to this item.`,
    );
  }

  const owner: WishlistOwnerSnapshot = item.wishlist.user;

  // Build pricing snapshots for the chosen item + open siblings and compute the
  // authoritative allocation (gross/net/commission per item) used for the split
  // and the ledger snapshot. The capacity check above already rejected overflow
  // beyond total room, so residue here is 0 for a valid quote.
  const nameById = new Map<string, string>([[item.id, item.name]]);
  for (const other of openItems) nameById.set(other.id, other.name);

  const snapshots: ItemPricingSnapshot[] = [
    {
      id: item.id,
      priceKobo: toKobo(item.price),
      commissionBudgetKobo: toKobo(item.commission_amount),
      fundingTargetKobo: item.funding_target
        ? toKobo(item.funding_target)
        : toKobo(item.price),
      contributedKobo: toKobo(item.contributed),
      netAllocatedKobo: toKobo(item.net_allocated),
      commissionCollectedKobo: toKobo(item.commission_collected),
      legacyNetBaselineKobo: toKobo(item.legacy_net_baseline),
      fundedAt: item.funded_at,
      pricingVersion: item.pricing_version ?? 1,
      sortOrder: item.sort_order,
    },
    ...openItems
      .filter((other) => other.id !== item.id)
      .map((other) => ({
        id: other.id,
        priceKobo: toKobo(other.price),
        commissionBudgetKobo: toKobo(other.commission_amount),
        fundingTargetKobo: other.funding_target
          ? toKobo(other.funding_target)
          : toKobo(other.price),
        contributedKobo: toKobo(other.contributed),
        netAllocatedKobo: toKobo(other.net_allocated),
        commissionCollectedKobo: toKobo(other.commission_collected),
        legacyNetBaselineKobo: toKobo(other.legacy_net_baseline),
        fundedAt: null,
        pricingVersion: other.pricing_version ?? 1,
        sortOrder: other.sort_order,
      })),
  ];

  const targetSnapshot = snapshots.find((s) => s.id === item.id);
  const allocation = allocatePaymentAcrossItems({
    targetItemId: item.id,
    grossGiftKobo: toKobo(amount),
    items: snapshots,
  });

  const quote: WishlistGiftQuote = {
    parts: allocation.parts.map((part) => ({
      ...part,
      itemName: nameById.get(part.itemId) ?? "",
    })),
    grossTotal: allocation.grossTotal / 100,
    netTotal: allocation.netTotal / 100,
    commissionTotal: allocation.commissionTotal / 100,
    residue: allocation.residue / 100,
    capacity: allocation.capacity / 100,
    wishlistId: item.wishlist_id,
    targetItemId: item.id,
    // Pricing-era snapshot for the payment intent ledger (1 legacy, 2 retired
    // markup, 3 deduction). Recorded verbatim; never inferred from the parts.
    pricingVersion: targetSnapshot?.pricingVersion ?? 1,
  };

  if (!owner.subAccountCode) {
    const totals = await prisma.wishlist_contributions.aggregate({
      where: {
        status: "completed",
        item: { wishlist: { user_id: owner.id } },
      },
      _sum: { amount: true },
    });
    const collected = Number(totals._sum.amount ?? 0);
    if (collected + amount > UNVERIFIED_WISHLIST_CAP) {
      const capLeft = Math.max(UNVERIFIED_WISHLIST_CAP - collected, 0);
      throw new WishlistGiftBlockedError(
        capLeft > 0
          ? `This wishlist has ₦${capLeft.toLocaleString()} left under its ₦${UNVERIFIED_WISHLIST_CAP.toLocaleString()} collection cap.`
          : "This wishlist has reached its ₦500,000 collection cap until the owner verifies their identity.",
      );
    }
  }

  return { owner, remaining, otherRemaining, quote };
}

export function wishlistGiftDonorFilter(
  userId: string,
  _email: string | null | undefined,
): Prisma.wishlist_contributionsWhereInput {
  // Checkout email is a receipt address, not proof of account ownership.
  return { status: "completed", user_id: userId };
}
