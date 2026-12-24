import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { isAdminOrManager } from "@/lib/auth/admin-auth";
import {
  getDeviceTokensForBroadcast,
  getDeviceTokenStats,
} from "@/lib/notifications/device-token-service";
import { sendPushMulticast } from "@/lib/notifications/fcm-service";
import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { toSafeNotificationPath } from "@/lib/notifications/safe-path";

const MAX_TITLE_LENGTH = 120;
const MAX_MESSAGE_LENGTH = 500;

function jsonSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

function jsonError(error: string, status = 400) {
  return NextResponse.json({ success: false, error }, { status });
}

async function authorizeAdmin() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: jsonError("Unauthorized", 401) };
  }

  const isAuthorized = await isAdminOrManager(session.user.id);
  if (!isAuthorized) {
    return {
      error: jsonError("Forbidden: Admin or Manager role required", 403),
    };
  }

  return { error: null };
}

/**
 * GET /api/admin/notifications/broadcast
 * Returns registered device stats for the admin push notification console.
 */
export async function GET() {
  const { error } = await authorizeAdmin();
  if (error) return error;

  const [stats, webSubscriptions] = await Promise.all([
    getDeviceTokenStats(),
    prisma.web_push_subscriptions.count(),
  ]);
  return jsonSuccess({ stats, webSubscriptions });
}

/**
 * POST /api/admin/notifications/broadcast
 * Sends marketing or operational push notification broadcast to mobile users.
 */
export async function POST(request: NextRequest) {
  const { error: authError } = await authorizeAdmin();
  if (authError) return authError;

  let claimedKey: string | undefined;
  try {
    const rawBody: unknown = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return jsonError("Invalid JSON request body", 400);
    }
    const body = rawBody as Record<string, unknown>;
    const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
    const rawMessage =
      typeof body.message === "string" ? body.message.trim() : "";

    if (!rawTitle) {
      return jsonError("Notification title is required", 400);
    }
    if (rawTitle.length > MAX_TITLE_LENGTH) {
      return jsonError(
        `Notification title must be ${MAX_TITLE_LENGTH} characters or less`,
        400,
      );
    }

    if (!rawMessage) {
      return jsonError("Notification message is required", 400);
    }
    if (rawMessage.length > MAX_MESSAGE_LENGTH) {
      return jsonError(
        `Notification message must be ${MAX_MESSAGE_LENGTH} characters or less`,
        400,
      );
    }

    let safeImageUrl: string | undefined;
    if (body.imageUrl !== undefined && body.imageUrl !== null) {
      if (typeof body.imageUrl !== "string") {
        return jsonError("Banner image URL must be a valid http(s) URL", 400);
      }
      const trimmedImageUrl = body.imageUrl.trim();
      if (trimmedImageUrl) {
        if (
          !trimmedImageUrl.startsWith("https://") &&
          !trimmedImageUrl.startsWith("http://")
        ) {
          return jsonError("Banner image URL must be a valid http(s) URL", 400);
        }
        safeImageUrl = trimmedImageUrl;
      }
    }

    const safeAudience =
      body.audience === "creators" || body.audience === "donors"
        ? body.audience
        : "all";
    const safeUrl = typeof body.url === "string" ? body.url.trim() : "";

    const url = safeUrl ? toSafeNotificationPath(safeUrl) : "/dashboard";
    if (!url) return jsonError("Link must be a RefreeG page", 400);
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify([
          safeAudience,
          rawTitle,
          rawMessage,
          url,
          safeImageUrl ?? null,
        ]),
      )
      .digest("hex");
    const requestKey =
      typeof body.requestId === "string" &&
      /^[A-Za-z0-9_-]{1,100}$/.test(body.requestId)
        ? body.requestId
        : createHash("sha256")
            .update(JSON.stringify([safeAudience, rawTitle, rawMessage, url]))
            .digest("hex");
    const key = `broadcast:${requestKey}`;
    // The insert is the durable single-winner claim. Never resend a possibly
    // delivered FCM multicast after an ambiguous crash/network failure.
    const claim = await prisma.web_push_events.createMany({
      data: [
        {
          key,
          kind: "broadcast",
          target_id: randomUUID(),
          payload: {
            title: rawTitle,
            message: rawMessage,
            audience: safeAudience,
            url,
          },
          request_hash: fingerprint,
          mobile_status: "sending",
        },
      ],
      skipDuplicates: true,
    });
    if (!claim.count) {
      const previous = await prisma.web_push_events.findUnique({
        where: { key },
      });
      if (previous?.request_hash && previous.request_hash !== fingerprint)
        return jsonError(
          "Request ID already used for a different broadcast",
          409,
        );
      if (previous?.mobile_status === "finished" && previous.mobile_result)
        return jsonSuccess(previous.mobile_result);
      return jsonSuccess(
        {
          message:
            "Broadcast already queued; mobile delivery may be in progress or uncertain",
          webQueued: true,
          mobileStatus: previous?.mobile_status ?? "unknown",
          targetedDevices: 0,
          sentCount: 0,
          failureCount: 0,
          skipped: true,
        },
        202,
      );
    }
    claimedKey = key;
    const rows = await getDeviceTokensForBroadcast(safeAudience);
    const tokens = Array.from(new Set(rows.map((r) => r.token)));
    const pushResult = tokens.length
      ? await sendPushMulticast({
          tokens,
          title: rawTitle,
          body: rawMessage,
          imageUrl: safeImageUrl,
          data: {
            type: "general",
            url,
            sender: "admin_broadcast",
          },
        })
      : { sentCount: 0, failureCount: 0, skipped: false };

    const result = {
      message: tokens.length
        ? "Web broadcast queued; mobile delivery attempted"
        : "Web broadcast queued; no mobile devices matched",
      webQueued: true,
      targetedDevices: tokens.length,
      sentCount: pushResult.sentCount,
      failureCount: pushResult.failureCount,
      skipped: pushResult.skipped ?? false,
      mobileStatus: "finished",
    };
    await prisma.web_push_events.update({
      where: { key },
      data: { mobile_status: "finished", mobile_result: result },
    });
    return jsonSuccess(result);
  } catch (error: unknown) {
    if (claimedKey)
      await prisma.web_push_events
        .updateMany({
          where: { key: claimedKey, mobile_status: "sending" },
          data: { mobile_status: "unknown" },
        })
        .catch(() => {});
    console.error("Admin Push Broadcast Error:", error);
    return jsonError(
      error instanceof Error ? error.message : "Internal server error",
      500,
    );
  }
}
