import { Prisma, type web_push_events } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { interestOptions } from "@/lib/causes/interest-categories";
import { causePublicPath } from "@/lib/causes/slug";
import { wishlistSharePath } from "@/lib/wishlist/payout";
import {
  announcementAudience,
  announcementBlocks,
} from "@/lib/email/announcement-rows";
import { audienceWhere } from "@/lib/email/audience-sql";
import { toSafeNotificationPath } from "./safe-path";
import type { WebPushCategory, WebPushMessage } from "@/types/web-push-types";

const PAGE_SIZE = 200;

function message(
  event: web_push_events,
  category: WebPushCategory,
  title: string,
  body: string,
  url: string,
  type: string,
): WebPushMessage {
  return { title, message: body, url, category, type, dedupeKey: event.key };
}

async function campaignAudience(
  tx: Prisma.TransactionClient,
  event: web_push_events,
) {
  const cause = await tx.cause.findUnique({
    where: { id: event.target_id },
    select: {
      id: true,
      userId: true,
      title: true,
      slug: true,
      category: true,
      status: true,
      paused: true,
      compliance_paused: true,
      deleted_at: true,
    },
  });
  if (!cause || cause.deleted_at) return null;
  const url = causePublicPath(cause);
  const payload = event.payload as Record<string, unknown>;
  const publicCause =
    cause.status === "approved" && !cause.paused && !cause.compliance_paused;
  if (event.kind === "publication") {
    if (!publicCause) return null;
    const interests = interestOptions
      .filter((o) => o.campaignCategoryId === cause.category)
      .map((o) => o.id);
    return {
      where: {
        id: { not: cause.userId },
        interests: { hasSome: [...new Set([cause.category, ...interests])] },
      },
      msg: message(
        event,
        "new_campaigns",
        "New campaign",
        cause.title,
        url,
        "cause_created",
      ),
    };
  }
  if (event.kind === "campaign_donation")
    return {
      where: { id: cause.userId },
      msg: message(
        event,
        "campaign_funding",
        "Donation received",
        `Your campaign "${cause.title}" received a donation of ₦${Number(payload.amount).toLocaleString("en-NG")}.`,
        url,
        "donation_received",
      ),
    };
  if (event.kind === "campaign_update") {
    if (!publicCause) return null;
    const update = await tx.campaign_proof_updates.findFirst({
      where: { id: String(payload.receiptId), status: "approved" },
      select: { id: true },
    });
    if (!update) return null;
    return {
      where: { id: { not: cause.userId } },
      msg: message(
        event,
        "campaign_updates",
        "Campaign update",
        `"${cause.title}" has a new update.`,
        url,
        "campaign_update",
      ),
    };
  }
  return {
    where: { id: cause.userId },
    msg: message(
      event,
      "campaign_funding",
      "Campaign milestone",
      `"${cause.title}" reached ${payload.threshold}% of its funding goal.`,
      url,
      "campaign_milestone",
    ),
    ownerId: cause.userId,
  };
}

async function wishlistAudience(
  tx: Prisma.TransactionClient,
  event: web_push_events,
) {
  const list = await tx.wishlists.findUnique({
    where: { id: event.target_id },
    select: {
      user_id: true,
      title: true,
      slug: true,
      deleted_at: true,
      is_public: true,
      user: { select: { username: true } },
    },
  });
  if (!list || list.deleted_at) return null;
  const url =
    (list.is_public && wishlistSharePath(list.user.username, list.slug)) ||
    "/dashboard/wishlists";
  const payload = event.payload as Record<string, unknown>;
  const text =
    event.kind === "wishlist_item"
      ? `"${payload.itemName}" on your wishlist is fully funded.`
      : event.kind === "wishlist_milestone"
        ? `"${list.title}" reached ${payload.threshold}% of its funding goal.`
        : `"${list.title}" received a contribution of ₦${Number(payload.amount).toLocaleString("en-NG")}.`;
  return {
    where: { id: list.user_id },
    msg: message(
      event,
      "wishlist_activity",
      "Wishlist update",
      text,
      url,
      event.kind,
    ),
  };
}

async function enqueuePage(
  tx: Prisma.TransactionClient,
  ids: string[],
  msg: WebPushMessage,
  ownerId?: string,
) {
  if (!ids.length) return;
  const created = await tx.notifications.createManyAndReturn({
    data: ids.map((userId) => ({
      user_id: userId,
      title: msg.title,
      message: msg.message,
      type: msg.type,
      dedupe_key: msg.dedupeKey,
      data: {
        url: msg.url,
        webCategory:
          ownerId && ownerId !== userId ? "campaign_updates" : msg.category,
      },
    })),
    skipDuplicates: true,
    select: { id: true, user_id: true },
  });
  if (!created.length) return;
  const subscriptions = await tx.web_push_subscriptions.findMany({
    where: { user_id: { in: created.map((n) => n.user_id) } },
    select: {
      id: true,
      user_id: true,
      user: { select: { webPushPreferences: true } },
    },
  });
  const byUser = new Map(created.map((n) => [n.user_id, n.id]));
  if (!subscriptions.length) return;
  await tx.web_push_deliveries.createMany({
    data: subscriptions
      .filter((s) => {
        const category =
          ownerId && ownerId !== s.user_id ? "campaign_updates" : msg.category;
        return s.user.webPushPreferences?.[category] ?? true;
      })
      .map((s) => ({
        subscription_id: s.id,
        notification_id: byUser.get(s.user_id)!,
      })),
    skipDuplicates: true,
  });
}

async function fanout(tx: Prisma.TransactionClient, event: web_push_events) {
  let ids: string[];
  let msg: WebPushMessage;
  let ownerId: string | undefined;
  const payload = event.payload as Record<string, unknown>;
  if (event.kind === "announcement") {
    const row = await tx.emailAnnouncement.findUnique({
      where: { id: event.target_id },
    });
    if (!row || row.status !== "sent") return [];
    const after = event.cursor
      ? Prisma.sql`AND p.id > ${event.cursor}::uuid`
      : Prisma.empty;
    const users = await tx.$queryRaw<
      { id: string }[]
    >`SELECT p.id FROM profiles p WHERE ${audienceWhere(announcementAudience(row), "web")} ${after} ORDER BY p.id LIMIT ${PAGE_SIZE}`;
    ids = users.map((u) => u.id);
    const blocks = announcementBlocks(row);
    const paragraph = blocks.find(
      (block) => block.type === "paragraph" && !/\{\w+\}/.test(block.text),
    );
    const button = blocks.find((block) => block.type === "button");
    msg = message(
      event,
      "product_news",
      /\{\w+\}/.test(row.title) ? "RefreeG announcement" : row.title,
      paragraph?.type === "paragraph"
        ? paragraph.text.slice(0, 500)
        : "There is a new announcement from RefreeG.",
      toSafeNotificationPath(
        button?.type === "button" ? button.url : row.link_path,
      ) ?? "/dashboard",
      "general",
    );
  } else {
    let where: Prisma.UserWhereInput;
    if (event.kind === "broadcast") {
      where =
        payload.audience === "creators"
          ? { causes: { some: { deleted_at: null } } }
          : payload.audience === "donors"
            ? { donations: { some: { status: "completed" } } }
            : {};
      msg = message(
        event,
        "product_news",
        String(payload.title),
        String(payload.message),
        toSafeNotificationPath(payload.url) ?? "/dashboard",
        "general",
      );
    } else {
      const audience = event.kind.startsWith("wishlist")
        ? await wishlistAudience(tx, event)
        : await campaignAudience(tx, event);
      if (!audience) return [];
      where = audience.where;
      msg = audience.msg;
      ownerId =
        "ownerId" in audience
          ? (audience.ownerId as string | undefined)
          : undefined;
    }
    if (
      event.kind === "campaign_update" ||
      event.kind === "campaign_milestone"
    ) {
      const cause = await tx.cause.findUnique({
        where: { id: event.target_id },
        select: {
          userId: true,
          status: true,
          paused: true,
          compliance_paused: true,
        },
      });
      if (!cause) return [];
      const publiclyVisible =
        cause.status === "approved" &&
        !cause.paused &&
        !cause.compliance_paused;
      const after = event.cursor
        ? Prisma.sql`AND p.id > ${event.cursor}::uuid`
        : Prisma.empty;
      const owner =
        event.kind === "campaign_milestone"
          ? Prisma.sql`p.id = ${cause.userId}::uuid`
          : Prisma.sql`FALSE`;
      const followers = publiclyVisible
        ? Prisma.sql`
        OR (p.id <> ${cause.userId}::uuid AND (
          EXISTS (SELECT 1 FROM campaign_follows f WHERE f.cause_id = ${event.target_id}::uuid
            AND (f.user_id = p.id OR (f.user_id IS NULL AND p.email_verified IS NOT NULL AND lower(f.email) = lower(p.email))))
          OR EXISTS (SELECT 1 FROM donations d WHERE d.cause_id = ${event.target_id}::uuid AND d.status = 'completed'
            AND (d.user_id = p.id OR (d.user_id IS NULL AND p.email_verified IS NOT NULL AND lower(d.email) = lower(p.email))))
          OR EXISTS (SELECT 1 FROM crypto_donations d WHERE d.cause_id = ${event.target_id}::uuid AND d.status = 'completed' AND d.user_id = p.id)
        ))`
        : Prisma.empty;
      const users = await tx.$queryRaw<
        { id: string }[]
      >`SELECT p.id FROM profiles p WHERE p.is_blocked IS NOT TRUE
        AND (${owner} ${followers}) ${after} ORDER BY p.id LIMIT ${PAGE_SIZE}`;
      ids = users.map((u) => u.id);
      await enqueuePage(tx, ids, msg, ownerId);
      return ids;
    }
    const users = await tx.user.findMany({
      where: {
        AND: [
          where,
          { OR: [{ isBlocked: false }, { isBlocked: null }] },
          ...(event.cursor ? [{ id: { gt: event.cursor } }] : []),
        ],
      },
      select: { id: true },
      orderBy: { id: "asc" },
      take: PAGE_SIZE,
    });
    ids = users.map((u) => u.id);
  }
  await enqueuePage(tx, ids, msg, ownerId);
  return ids;
}

export async function processWebEvents() {
  const now = new Date();
  const events = await prisma.web_push_events.findMany({
    where: {
      kind: { not: "legacy_follower_email" },
      processed_at: null,
      next_attempt_at: { lte: now },
    },
    orderBy: [{ next_attempt_at: "asc" }, { key: "asc" }],
    take: 20,
  });
  for (const event of events) {
    try {
      await prisma.$transaction(
        async (tx) => {
          // Conditional update acquires the row lock. Cursor advancement and jobs commit together.
          const claim = await tx.web_push_events.updateMany({
            where: {
              key: event.key,
              cursor: event.cursor,
              processed_at: null,
              next_attempt_at: { lte: now },
            },
            data: { next_attempt_at: new Date(now.getTime() + 1000) },
          });
          if (!claim.count) return;
          const ids = await fanout(tx, event);
          await tx.web_push_events.update({
            where: { key: event.key },
            data: {
              ...(ids.length === PAGE_SIZE
                ? { cursor: ids[ids.length - 1] }
                : { processed_at: new Date(), payload: {} }),
            },
          });
        },
        { timeout: 20_000 },
      );
    } catch {
      // A failed transaction rolls back the cursor and all writes.
      console.error("[web-push] Event fan-out failed", event.kind);
      await prisma.web_push_events.updateMany({
        where: {
          key: event.key,
          cursor: event.cursor,
          processed_at: null,
          next_attempt_at: { lte: now },
        },
        data: { next_attempt_at: new Date(Date.now() + 60_000) },
      });
    }
  }
}
