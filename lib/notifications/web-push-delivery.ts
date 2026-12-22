import "server-only";
import { randomUUID } from "node:crypto";
import webpush from "web-push";
import { prisma } from "@/lib/prisma";
import { lagosDay } from "@/lib/campaign-analytics/period";
import { toSafeNotificationPath } from "./safe-path";
import { isPushEndpoint } from "./web-push-endpoint";
import {
  defaultWebPushPreferences,
  quietHoursEnd,
  PUSH_ATTEMPT_LIMIT,
  PUSH_EXPIRY_MS,
  pushRetentionMs,
  retryAt,
} from "./web-push-policy";
import type { WebPushCategory } from "@/types/web-push-types";
import type { WebPushDeliveryStatus } from "@prisma/client";

const BATCH_SIZE = 25;
const LEASE_MS = 60_000;

export function pushConfigured() {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.VAPID_SUBJECT,
  );
}

async function finish(
  id: string,
  lease: string,
  status: WebPushDeliveryStatus,
  error?: string,
  next?: Date,
) {
  await prisma.web_push_deliveries.updateMany({
    where: { id, lease_token: lease, status: "pending" },
    data: {
      status,
      lease_until: null,
      lease_token: null,
      last_error: error ?? null,
      finished_at: status === "pending" ? null : new Date(),
      ...(next ? { next_attempt_at: next } : {}),
    },
  });
}

async function deliver(id: string) {
  const now = new Date();
  const lease = randomUUID();
  const claim = await prisma.web_push_deliveries.updateMany({
    where: {
      id,
      status: "pending",
      next_attempt_at: { lte: now },
      OR: [{ lease_until: null }, { lease_until: { lt: now } }],
    },
    data: {
      lease_token: lease,
      lease_until: new Date(now.getTime() + LEASE_MS),
    },
  });
  if (!claim.count) return;
  const job = await prisma.web_push_deliveries.findUnique({
    where: { id },
    include: {
      notification: true,
      subscription: {
        include: {
          user: { select: { isBlocked: true, webPushPreferences: true } },
        },
      },
    },
  });
  if (!job || job.lease_token !== lease) return;
  const { notification, subscription } = job;
  const data = notification.data as Record<string, unknown> | null;
  const category = data?.webCategory as WebPushCategory;
  const prefs =
    subscription.user.webPushPreferences ?? defaultWebPushPreferences;
  if (
    notification.user_id !== subscription.user_id ||
    subscription.user.isBlocked ||
    !prefs[category]
  ) {
    await finish(id, lease, "cancelled", "Preferences or recipient changed");
    return;
  }
  if (now.getTime() - notification.created_at.getTime() >= PUSH_EXPIRY_MS) {
    await finish(id, lease, "expired", "Delivery expired");
    return;
  }
  if (job.attempts >= PUSH_ATTEMPT_LIMIT) {
    await finish(id, lease, "failed", "Retry limit reached");
    return;
  }
  const quietEnd = prefs.quiet_hours ? quietHoursEnd(now) : null;
  if (quietEnd) {
    await finish(id, lease, "pending", "Quiet hours", quietEnd);
    return;
  }
  if (category === "new_campaigns") {
    const day = lagosDay(now);
    await prisma.web_push_daily_claims.createMany({
      data: [
        {
          user_id: notification.user_id,
          day,
          notification_id: notification.id,
        },
      ],
      skipDuplicates: true,
    });
    const daily = await prisma.web_push_daily_claims.findUnique({
      where: { user_id_day: { user_id: notification.user_id, day } },
    });
    if (daily?.notification_id !== notification.id) {
      await finish(id, lease, "cancelled", "Daily campaign limit reached");
      return;
    }
  }
  if (!isPushEndpoint(subscription.endpoint)) {
    await finish(id, lease, "failed", "Invalid push endpoint");
    return;
  }
  const attempted = await prisma.web_push_deliveries.updateMany({
    where: {
      id,
      lease_token: lease,
      status: "pending",
      lease_until: { gt: new Date() },
    },
    data: { attempts: { increment: 1 } },
  });
  if (!attempted.count) return;
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify({
        title: notification.title.slice(0, 120),
        body: notification.message.slice(0, 500),
        url: toSafeNotificationPath(data?.url) ?? "/dashboard",
        tag: notification.id,
      }),
      {
        TTL: Math.max(
          0,
          Math.floor(
            (PUSH_EXPIRY_MS -
              (now.getTime() - notification.created_at.getTime())) /
              1000,
          ),
        ),
        timeout: 10_000,
        vapidDetails: {
          subject: process.env.VAPID_SUBJECT!,
          publicKey: process.env.VAPID_PUBLIC_KEY!,
          privateKey: process.env.VAPID_PRIVATE_KEY!,
        },
      },
    );
    await finish(id, lease, "sent");
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await prisma.web_push_subscriptions.deleteMany({
        where: {
          id: subscription.id,
          user_id: subscription.user_id,
          endpoint: subscription.endpoint,
          p256dh: subscription.p256dh,
          auth: subscription.auth,
        },
      });
      await finish(id, lease, "cancelled", "Subscription expired");
    } else {
      const retryable =
        status === undefined ||
        status === 408 ||
        status === 429 ||
        status >= 500;
      const retry = retryable && job.attempts + 1 < PUSH_ATTEMPT_LIMIT;
      await finish(
        id,
        lease,
        retry ? "pending" : "failed",
        status ? `Push service HTTP ${status}` : "Push transport failed",
        retry ? retryAt(new Date(), job.attempts + 1) : undefined,
      );
    }
  }
}

export async function deliverPendingWebPushes() {
  if (!pushConfigured()) return;
  const now = new Date();
  const rows = await prisma.web_push_deliveries.findMany({
    where: {
      status: "pending",
      next_attempt_at: { lte: now },
      OR: [{ lease_until: null }, { lease_until: { lt: now } }],
    },
    select: { id: true },
    orderBy: { next_attempt_at: "asc" },
    take: BATCH_SIZE,
  });
  for (let i = 0; i < rows.length; i += 5) {
    await Promise.allSettled(rows.slice(i, i + 5).map((r) => deliver(r.id)));
  }
}

export async function cleanupWebPushDeliveries(now = new Date()) {
  // Expiry must work even if VAPID is not configured.
  const expired = await prisma.web_push_deliveries.findMany({
    where: {
      status: "pending",
      notification: {
        created_at: { lt: new Date(now.getTime() - PUSH_EXPIRY_MS) },
      },
      OR: [{ lease_until: null }, { lease_until: { lt: now } }],
    },
    select: { id: true },
    take: 500,
  });
  const expiredResult = await prisma.web_push_deliveries.updateMany({
    where: {
      id: { in: expired.map((r) => r.id) },
      status: "pending",
      OR: [{ lease_until: null }, { lease_until: { lt: now } }],
    },
    data: {
      status: "expired",
      finished_at: now,
      last_error: "Expired",
      lease_token: null,
      lease_until: null,
    },
  });
  const cutoff = new Date(now.getTime() - pushRetentionMs());
  const terminal = await prisma.web_push_deliveries.findMany({
    where: {
      status: { in: ["sent", "failed", "cancelled", "expired"] },
      finished_at: { lt: cutoff },
    },
    select: { id: true },
    orderBy: { finished_at: "asc" },
    take: 500,
  });
  const deletedResult = await prisma.web_push_deliveries.deleteMany({
    where: {
      id: { in: terminal.map((r) => r.id) },
      status: { not: "pending" },
    },
  });
  const claims = await prisma.web_push_daily_claims.findMany({
    where: { day: { lt: cutoff } },
    take: 500,
    select: { user_id: true, day: true },
  });
  const deletedClaims = claims.length
    ? await prisma.web_push_daily_claims.deleteMany({ where: { OR: claims } })
    : { count: 0 };
  return {
    expiredPending: expiredResult.count,
    deletedTerminal: deletedResult.count,
    deletedDailyClaims: deletedClaims.count,
  };
}
