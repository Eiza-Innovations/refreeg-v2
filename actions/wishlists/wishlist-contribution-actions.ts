"use server";

import { prisma } from "@/lib/prisma";
import { buildFillPlan, fillItemUpToNeed } from "@/lib/wishlist/overflow";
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

  const target = await prisma.wishlist_items.findUnique({
    where: { id: itemId },
    select: {
      id: true,
      name: true,
      price: true,
      contributed: true,
      wishlist_id: true,
    },
  });
  if (!target) throw new Error("Wishlist item no longer exists.");

  const candidates = await prisma.wishlist_items.findMany({
    where: { wishlist_id: target.wishlist_id, funded_at: null },
    select: { id: true, name: true, price: true, contributed: true },
  });

  const plan = buildFillPlan(
    {
      id: target.id,
      name: target.name,
      price: Number(target.price),
      contributed: Number(target.contributed),
    },
    amount,
    candidates.map((candidate) => ({
      ...candidate,
      price: Number(candidate.price),
      contributed: Number(candidate.contributed),
    })),
  );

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

      let contribution: any;

      if (paystackReference) {
        const claimed = await tx.wishlist_contributions.updateMany({
          where: { paystack_reference: paystackReference, status: "pending" },
          data: contributionData,
        });

        if (claimed.count === 1) {
          contribution = await tx.wishlist_contributions.findFirstOrThrow({
            where: { paystack_reference: paystackReference },
          });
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
            };
          }

          contribution = await tx.wishlist_contributions.create({
            data: { item_id: itemId, ...contributionData },
          });
        }
      } else {
        contribution = await tx.wishlist_contributions.create({
          data: { item_id: itemId, ...contributionData },
        });
      }

      const recorded: {
        itemName: string;
        amount: number;
        newlyFunded: boolean;
      }[] = [];
      for (const part of plan.parts) {
        const fill = await fillItemUpToNeed(tx, part.itemId, part.amount);
        if (fill && fill.filled > 0) {
          recorded.push({
            itemName: part.itemName,
            amount: fill.filled,
            newlyFunded: fill.newlyFunded,
          });
        }
      }

      return {
        alreadyRecorded: false as const,
        contribution: mapPrismaToWishlistContribution(contribution),
        recorded,
        itemName: target.name,
        wishlistId: target.wishlist_id,
      };
    },
    { maxWait: 10_000, timeout: 15_000 },
  );

  if (result.alreadyRecorded) {
    return result.contribution;
  }

  await sendContributionEmails({
    wishlistId: result.wishlistId,
    itemName: result.itemName,
    recorded: result.recorded,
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
  recorded: { itemName: string; amount: number; newlyFunded: boolean }[];
  amount: number;
  data: WishlistContributionData;
  paystackReference?: string | null;
  effectiveAnonymous: boolean;
  effectiveName: string | undefined;
}): Promise<void> {
  const {
    wishlistId,
    itemName,
    recorded,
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

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com";
  const sharePath = wishlistSharePath(wishlist.user.username, wishlist.slug);
  const wishlistUrl = sharePath
    ? `${appUrl}${sharePath}`
    : `${appUrl}/dashboard/wishlists`;

  const splitParts = recorded.map((part) => ({
    itemName: part.itemName,
    amount: part.amount,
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
  }).catch((err) =>
    console.error("Error sending wishlist contribution email:", err),
  );

  for (const part of recorded) {
    if (part.newlyFunded) {
      sendWishlistItemFundedEmail({
        to: wishlist.user.email,
        ownerName: wishlist.user.fullName || "Wishlist Owner",
        wishlistTitle: wishlist.title,
        itemName: part.itemName,
        amount: part.amount,
        wishlistUrl,
      }).catch((err) =>
        console.error("Error sending wishlist funded email:", err),
      );
    }
  }
}
