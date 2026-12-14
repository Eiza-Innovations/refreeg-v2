"use server";

import { appUrl as getAppUrl } from "@/lib/app-url";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { applyAllocationLedger } from "@/lib/wishlist/overflow";
import { mapPrismaToWishlistContribution } from "@/lib/wishlist/mappers";
import { wishlistSharePath } from "@/lib/wishlist/payout";
import { revalidateSharePath } from "@/lib/wishlist/payout.server";
import { resolvePublicDisplayName } from "@/lib/users/display-name";
import {
  sendWishlistContributionEmail,
  sendWishlistGiftReceiptEmail,
  sendWishlistItemFundedEmail,
} from "@/services/mail";
import type {
  WishlistContribution,
  WishlistContributionData,
  PaymentProviderType,
} from "@/types";

import { publicUserSelect } from "./_shared";

export interface WishlistPaymentQuoteSnapshot {
  wishlistId: string;
  ownerUserId: string;
  creatorNet: number;
  commission: number;
  serviceFee: number;
  quotedProcessorFee: number;
  totalCharged: number;
  pricingVersion: number;
  destinationSnapshot: string | null;
}

export async function createWishlistPaymentIntent(
  reference: string,
  input: {
    itemId: string;
    userId: string | null;
    amount: number;
    name: string;
    email: string;
    isAnonymous: boolean;
    message: string;
    paymentProvider: PaymentProviderType;
    quote?: WishlistPaymentQuoteSnapshot;
  },
): Promise<void> {
  try {
    await prisma.wishlist_contributions.create({
      data: {
        item_id: input.itemId,
        ...(input.userId ? { user_id: input.userId } : {}),
        amount: input.amount,
        name: input.name || null,
        email: input.email,
        message: input.message || null,
        is_anonymous: input.isAnonymous,
        status: "pending",
        paystack_reference: reference,
        payment_provider: input.paymentProvider,
        ...(input.quote
          ? {
              wishlist_id: input.quote.wishlistId,
              owner_user_id: input.quote.ownerUserId,
              creator_net: input.quote.creatorNet,
              commission: input.quote.commission,
              service_fee: input.quote.serviceFee,
              quoted_processor_fee: input.quote.quotedProcessorFee,
              total_charged: input.quote.totalCharged,
              pricing_version: input.quote.pricingVersion,
              destination_snapshot: input.quote.destinationSnapshot,
            }
          : {}),
      },
    });
  } catch (error: any) {
    if (error?.code === "P2002") return;
    console.error("Wishlist payment intent not recorded:", error);
  }
}

export async function findWishlistPaymentIntent(reference: string): Promise<{
  item_id: string;
  user_id: string | null;
  amount: number;
  name: string | null;
  email: string;
  message: string | null;
  is_anonymous: boolean;
  wishlist_id: string | null;
  owner_user_id: string | null;
  commission: number | null;
  creator_net: number | null;
  service_fee: number | null;
  quoted_processor_fee: number | null;
  total_charged: number | null;
  pricing_version: number | null;
  destination_snapshot: string | null;
} | null> {
  const row = await prisma.wishlist_contributions.findFirst({
    where: { paystack_reference: reference, status: "pending" },
    select: {
      item_id: true,
      user_id: true,
      amount: true,
      name: true,
      email: true,
      message: true,
      is_anonymous: true,
      wishlist_id: true,
      owner_user_id: true,
      commission: true,
      creator_net: true,
      service_fee: true,
      quoted_processor_fee: true,
      total_charged: true,
      pricing_version: true,
      destination_snapshot: true,
    },
  });
  if (!row || !row.item_id) return null;
  return {
    item_id: row.item_id,
    user_id: row.user_id,
    amount: Number(row.amount),
    name: row.name,
    email: row.email,
    message: row.message,
    is_anonymous: row.is_anonymous,
    wishlist_id: row.wishlist_id,
    owner_user_id: row.owner_user_id,
    commission: row.commission != null ? Number(row.commission) : null,
    creator_net: row.creator_net != null ? Number(row.creator_net) : null,
    service_fee: row.service_fee != null ? Number(row.service_fee) : null,
    quoted_processor_fee:
      row.quoted_processor_fee != null
        ? Number(row.quoted_processor_fee)
        : null,
    total_charged: row.total_charged != null ? Number(row.total_charged) : null,
    pricing_version: row.pricing_version,
    destination_snapshot: row.destination_snapshot,
  };
}

export async function recordWishlistContribution(
  itemId: string,
  userId: string | null,
  data: WishlistContributionData,
  paystackReference?: string | null,
  paymentProvider: PaymentProviderType = "paystack",
): Promise<WishlistContribution> {
  const amount = Number(data.amount);

  if (paystackReference) {
    const existing = await prisma.wishlist_contributions.findFirst({
      where: { paystack_reference: paystackReference, status: "completed" },
    });
    if (existing) {
      return mapPrismaToWishlistContribution(existing);
    }
  }

  const { effectiveAnonymous, effectiveName } = await resolveEffectiveGiver(
    userId,
    data,
  );

  const intent = paystackReference
    ? await findWishlistPaymentIntent(paystackReference)
    : null;

  const targetItemId = intent?.item_id ?? itemId;
  const target = await prisma.wishlist_items.findUnique({
    where: { id: targetItemId },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      wishlist_id: true,
      pricing_version: true,
    },
  });
  if (!target) throw new Error("Wishlist item no longer exists.");

  const wishlistId = intent?.wishlist_id ?? target.wishlist_id;
  const pricingVersion = intent?.pricing_version ?? target.pricing_version ?? 1;
  const quotedCommission = intent?.commission ?? null;

  const result = await prisma.$transaction(
    async (tx) => {
      const contributionData = {
        ...(userId ? { user_id: userId } : {}),
        ...(paystackReference ? { paystack_reference: paystackReference } : {}),
        payment_provider: paymentProvider,
        amount,
        name: effectiveAnonymous ? "Anonymous" : effectiveName || null,
        email: data.email,
        message: data.message || null,
        is_anonymous: effectiveAnonymous,
        status: "completed" as const,
      };

      let contributionId: string;
      let contributionRow: any;

      if (paystackReference) {
        // Atomic claim: only the first finalizer flips pending -> completed.
        const claimed = await tx.wishlist_contributions.updateMany({
          where: { paystack_reference: paystackReference, status: "pending" },
          data: contributionData,
        });

        if (claimed.count === 1) {
          contributionRow = await tx.wishlist_contributions.findFirstOrThrow({
            where: { paystack_reference: paystackReference },
          });
          contributionId = contributionRow.id;
        } else {
          const alreadyCompleted = await tx.wishlist_contributions.findFirst({
            where: {
              paystack_reference: paystackReference,
              status: "completed",
            },
          });
          if (alreadyCompleted) {
            return {
              alreadyRecorded: true as const,
              contribution: mapPrismaToWishlistContribution(alreadyCompleted),
              settled: null,
            };
          }
          // No pending row to claim (legacy direct call): create completed.
          contributionRow = await tx.wishlist_contributions.create({
            data: { item_id: targetItemId, ...contributionData },
          });
          contributionId = contributionRow.id;
        }
      } else {
        contributionRow = await tx.wishlist_contributions.create({
          data: { item_id: targetItemId, ...contributionData },
        });
        contributionId = contributionRow.id;
      }

      const settled = await applyAllocationLedger({
        tx,
        contributionId,
        wishlistId,
        targetItemId,
        grossGiftNaira: amount,
        pricingVersion,
      });

      const settlementFlagged =
        quotedCommission != null &&
        Math.abs(settled.commissionTotal - quotedCommission) > 0.005;

      await tx.wishlist_contributions.update({
        where: { id: contributionId },
        data: {
          creator_net: settled.netTotal,
          commission: settled.commissionTotal,
          ...(intent?.service_fee != null
            ? { service_fee: intent.service_fee }
            : {}),
          ...(intent?.quoted_processor_fee != null
            ? { quoted_processor_fee: intent.quoted_processor_fee }
            : {}),
          ...(intent?.total_charged != null
            ? { total_charged: intent.total_charged }
            : {}),
          pricing_version: pricingVersion,
          settlement_flagged: settlementFlagged,
        },
      });

      return {
        alreadyRecorded: false as const,
        contribution: mapPrismaToWishlistContribution(contributionRow),
        settled,
      };
    },
    { maxWait: 10_000, timeout: 15_000 },
  );

  if (result.alreadyRecorded) {
    return result.contribution;
  }

  await sendContributionEmails({
    wishlistId,
    itemName: target.name,
    settled: result.settled,
    amount,
    data,
    paystackReference,
    effectiveAnonymous,
    effectiveName,
  }).catch((err) =>
    console.error("Error fetching wishlist owner for email:", err),
  );

  return result.contribution;
}

async function resolveEffectiveGiver(
  userId: string | null,
  data: WishlistContributionData,
): Promise<{ effectiveAnonymous: boolean; effectiveName: string | undefined }> {
  let effectiveAnonymous = Boolean(data.isAnonymous);
  let effectiveName = data.name;

  if (userId) {
    const giverProfile = await prisma.user?.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });
    if (giverProfile) {
      if (giverProfile.donationPreference === "anonymous") {
        effectiveAnonymous = true;
      }
      if (!effectiveAnonymous) {
        effectiveName = resolvePublicDisplayName(
          giverProfile,
          data.name || "A giver",
        );
      }
    }
  }

  return { effectiveAnonymous, effectiveName };
}

async function sendContributionEmails(args: {
  wishlistId: string;
  itemName: string;
  settled: {
    parts: {
      itemId: string;
      itemName: string;
      gross: number;
      net: number;
      commission: number;
      newlyFunded: boolean;
    }[];
    grossTotal: number;
    netTotal: number;
    commissionTotal: number;
    residue: number;
  } | null;
  amount: number;
  data: WishlistContributionData;
  paystackReference?: string | null;
  effectiveAnonymous: boolean;
  effectiveName: string | undefined;
}): Promise<void> {
  const {
    wishlistId,
    itemName,
    settled,
    amount,
    data,
    paystackReference,
    effectiveAnonymous,
    effectiveName,
  } = args;

  const wishlist = await prisma.wishlists.findUnique({
    where: { id: wishlistId },
    select: {
      title: true,
      slug: true,
      user: { select: { fullName: true, email: true, username: true } },
    },
  });
  if (!wishlist) return;

  revalidateSharePath(wishlist.user.username, wishlist.slug);

  const appUrl = getAppUrl();
  const sharePath = wishlistSharePath(wishlist.user.username, wishlist.slug);
  const wishlistUrl = sharePath
    ? `${appUrl}${sharePath}`
    : `${appUrl}/dashboard/wishlists`;

  const splitParts = (settled?.parts ?? []).map((part) => ({
    itemName: part.itemName,
    amount: part.gross,
  }));
  const appliedTotal = splitParts.reduce((sum, part) => sum + part.amount, 0);
  const residue = Math.max(amount - appliedTotal, 0);
  const breakdown =
    residue > 0
      ? [
          ...splitParts,
          { itemName: "Not applied (wishlist filled up)", amount: residue },
        ]
      : splitParts;
  const isSplit = breakdown.length > 1;

  if (data.email) {
    sendWishlistGiftReceiptEmail({
      to: data.email,
      giverName: effectiveAnonymous ? null : effectiveName || null,
      wishlistTitle: wishlist.title,
      itemName,
      amount,
      wishlistUrl,
      reference: paystackReference ?? null,
      giftNote: data.message,
      isAnonymous: effectiveAnonymous,
      splits: isSplit ? breakdown : undefined,
    }).catch((err) =>
      console.error("Error sending wishlist gift receipt email:", err),
    );
  }

  if (!wishlist.user.email) return;

  const giverName = effectiveAnonymous
    ? "An anonymous giver"
    : effectiveName || "A giver";

  sendWishlistContributionEmail({
    to: wishlist.user.email,
    ownerName: wishlist.user.fullName || "Wishlist Owner",
    giverName,
    wishlistTitle: wishlist.title,
    itemName,
    amount,
    wishlistUrl,
    giftNote: data.message,
    splits: isSplit ? breakdown : undefined,
    // Deduction-model disclosure: what the owner actually receives from this
    // gift after the 5% commission. 0 (legacy gifts) hides the block.
    creatorNet: settled?.netTotal,
    commission: settled?.commissionTotal,
  }).catch((err) =>
    console.error("Error sending wishlist contribution email:", err),
  );

  for (const part of settled?.parts ?? []) {
    // Only notify when this payment newly finished the item (funded_at crossed
    // inside the transaction). Avoids duplicate funded emails on re-runs/overflows.
    if (!part.newlyFunded) continue;
    sendWishlistItemFundedEmail({
      to: wishlist.user.email,
      ownerName: wishlist.user.fullName || "Wishlist Owner",
      wishlistTitle: wishlist.title,
      itemName: part.itemName,
      amount: part.gross,
      wishlistUrl,
      netAmount: part.net,
      commission: part.commission,
    }).catch((err) =>
      console.error("Error sending wishlist funded email:", err),
    );
  }
}
