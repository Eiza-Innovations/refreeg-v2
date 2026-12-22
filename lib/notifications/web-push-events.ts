import type { Prisma } from "@prisma/client";
import type { WebPushEventKind } from "@/types/web-push-types";
import { reachedThresholds } from "./web-push-policy";
import { effectiveTarget } from "@/lib/wishlist/remaining";

export async function recordWebEvent(
  tx: Prisma.TransactionClient,
  key: string,
  kind: WebPushEventKind,
  targetId: string,
  payload: Prisma.InputJsonObject = {},
) {
  await tx.web_push_events.createMany({
    data: [{ key, kind, target_id: targetId, payload }],
    skipDuplicates: true,
  });
}

export async function recordCampaignFunding(
  tx: Prisma.TransactionClient,
  cause: { id: string; raised: unknown; goal: unknown },
  donationKey: string,
  amount: number,
) {
  await recordWebEvent(tx, donationKey, "campaign_donation", cause.id, {
    amount,
  });
  const thresholds = reachedThresholds(
    Number(cause.raised),
    Number(cause.goal),
  );
  if (!thresholds.length) return;
  await tx.web_push_events.createMany({
    data: thresholds.map((threshold) => ({
      key: `campaign:${cause.id}:milestone:${threshold}`,
      kind: "campaign_milestone",
      target_id: cause.id,
      payload: { threshold },
    })),
    skipDuplicates: true,
  });
}

export async function recordWishlistFunding(
  tx: Prisma.TransactionClient,
  wishlistId: string,
  contributionId: string,
  amount: number,
  funded: { itemId: string; itemName: string }[],
) {
  await recordWebEvent(
    tx,
    `wishlist:contribution:${contributionId}`,
    "wishlist_contribution",
    wishlistId,
    { amount },
  );
  const items = await tx.wishlist_items.findMany({
    where: { wishlist_id: wishlistId },
    select: { price: true, funding_target: true, contributed: true },
  });
  const totals = items.reduce(
    (sum, item) => {
      const target = effectiveTarget({
        price: Number(item.price),
        funding_target: Number(item.funding_target),
      });
      return {
        target: sum.target + target,
        raised: sum.raised + Math.min(target, Number(item.contributed)),
      };
    },
    { target: 0, raised: 0 },
  );
  const thresholds = reachedThresholds(totals.raised, totals.target);
  await tx.web_push_events.createMany({
    data: [
      ...thresholds.map((threshold) => ({
        key: `wishlist:${wishlistId}:milestone:${threshold}`,
        kind: "wishlist_milestone",
        target_id: wishlistId,
        payload: { threshold },
      })),
      ...funded.map((item) => ({
        key: `wishlist:item:${item.itemId}:funded`,
        kind: "wishlist_item",
        target_id: wishlistId,
        payload: { itemName: item.itemName },
      })),
    ],
    skipDuplicates: true,
  });
}
