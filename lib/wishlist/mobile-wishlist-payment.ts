import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";
import { prisma } from "@/lib/prisma";
import {
  FOREIGN_PAYOUT_CHECKOUT_ERROR,
  isForeignPayoutCountry,
} from "@/lib/payments/payout-country";
import {
  assertWishlistAcceptingGifts,
  WishlistGiftBlockedError,
} from "@/lib/wishlist/giving";
import { toIso } from "@/lib/wishlist/mappers";
import { wishlistSharePath } from "@/lib/wishlist/payout";
import { createWishlistPaymentIntentCore } from "@/lib/wishlist/wishlist-payment-intent";
import type {
  PrepareMobileWishlistPaymentInput,
  PreparedMobileWishlistPayment,
  RecordMobileWishlistIntentInput,
  WishlistGiftSummary,
} from "@/types/wishlist-types";

export async function prepareMobileWishlistPayment(
  params: PrepareMobileWishlistPaymentInput,
): Promise<PreparedMobileWishlistPayment> {
  const { owner, quote } = await assertWishlistAcceptingGifts(
    params.wishlistItemId,
    params.amount,
  );
  // Mobile pays through Paystack only, which cannot settle abroad.
  if (isForeignPayoutCountry(owner.payoutCountry)) {
    throw new WishlistGiftBlockedError(FOREIGN_PAYOUT_CHECKOUT_ERROR);
  }
  const wishlistCommission = quote.commissionTotal || undefined;
  const breakdown = calculatePaymentBreakdown({
    amount: params.amount,
    provider: "paystack",
    tipAmount: 0,
    isInternational: params.isInternational,
    commission: wishlistCommission,
  });
  const subaccounts = owner.subAccountCode
    ? [{ subaccount: owner.subAccountCode, share: params.amount * 100 }]
    : undefined;

  return {
    owner,
    quote,
    serviceFee: breakdown.serviceFee,
    providerFee: breakdown.providerFee,
    totalCharge: breakdown.totalCharge,
    wishlistCommission,
    subaccounts,
  };
}

export async function recordMobileWishlistIntent(
  params: RecordMobileWishlistIntentInput,
): Promise<void> {
  const { prepared } = params;
  await createWishlistPaymentIntentCore(
    params.reference,
    {
      itemId: params.itemId,
      userId: params.userId,
      amount: params.amount,
      name: params.name,
      email: params.email,
      isAnonymous: params.isAnonymous,
      message: params.message,
      paymentProvider: "paystack",
      quote: {
        wishlistId: prepared.quote.wishlistId,
        ownerUserId: prepared.owner.id,
        creatorNet: prepared.quote.netTotal,
        commission: prepared.quote.commissionTotal,
        serviceFee: prepared.serviceFee,
        quotedProcessorFee: prepared.providerFee,
        totalCharged: prepared.totalCharge,
        pricingVersion: prepared.quote.pricingVersion ?? 1,
        destinationSnapshot: prepared.owner.subAccountCode ?? null,
      },
    },
    { throwOnError: true },
  );
}

export async function loadVerifiedWishlistGift(
  reference: string,
): Promise<WishlistGiftSummary | null> {
  const row = await prisma.wishlist_contributions.findFirst({
    where: { paystack_reference: reference, status: "completed" },
    select: {
      amount: true,
      name: true,
      is_anonymous: true,
      created_at: true,
      item: {
        select: {
          name: true,
          wishlist: {
            select: {
              title: true,
              slug: true,
              user: { select: { username: true } },
            },
          },
        },
      },
      allocations: {
        select: {
          gross: true,
          item: { select: { name: true } },
        },
      },
    },
  });
  if (!row?.item) return null;

  const splits =
    row.allocations.length > 1
      ? row.allocations.map((a) => ({
          itemName: a.item.name,
          amount: Number(a.gross),
        }))
      : undefined;

  return {
    itemName: row.item.name,
    amount: Number(row.amount),
    giverName: row.is_anonymous ? "Anonymous" : row.name || "A giver",
    wishlistTitle: row.item.wishlist.title,
    sharePath: wishlistSharePath(
      row.item.wishlist.user.username,
      row.item.wishlist.slug,
    ),
    createdAt: toIso(row.created_at),
    ...(splits ? { splits } : {}),
  };
}
