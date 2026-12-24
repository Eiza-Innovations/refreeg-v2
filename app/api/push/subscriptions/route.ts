import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import {
  isPushEndpoint,
  isPushKey,
} from "@/lib/notifications/web-push-endpoint";

export async function POST(request: NextRequest) {
  const userId = (await auth())?.user?.id;
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null);
  // A delayed request from an old tab must not bind to a different session.
  if (body?.expectedUserId !== undefined && body.expectedUserId !== userId)
    return NextResponse.json(
      { error: "Account changed. Sign in again." },
      { status: 409 },
    );
  const rawEndpoint = body?.endpoint;
  const p256dh = body?.keys?.p256dh;
  const key = body?.keys?.auth;
  if (
    !isPushEndpoint(rawEndpoint) ||
    !isPushKey(p256dh, 65) ||
    !isPushKey(key, 16)
  ) {
    return NextResponse.json(
      { error: "Invalid subscription" },
      { status: 400 },
    );
  }
  const endpoint = new URL(rawEndpoint).href;
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // Serialize distinct registrations for this user as well as endpoint transfers.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"push-user:" + userId}, 0))::text`;
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${endpoint}, 0))::text`;
        const existing = await tx.web_push_subscriptions.findUnique({
          where: { endpoint },
        });
        const sameKeys = existing?.p256dh === p256dh && existing?.auth === key;
        if (existing?.user_id === userId && sameKeys) return "ok";
        // An endpoint URL alone is not proof of possession.
        if (existing && existing.user_id !== userId && !sameKeys)
          return "conflict";
        const now = new Date();
        const limit = await tx.web_push_registration_limits.findUnique({
          where: { user_id: userId },
        });
        const newWindow =
          !limit || now.getTime() - limit.window_start.getTime() >= 60 * 60_000;
        if (!newWindow && limit && limit.attempts >= 20) return "rate";
        await tx.web_push_registration_limits.upsert({
          where: { user_id: userId },
          create: { user_id: userId, window_start: now, attempts: 1 },
          update: newWindow
            ? { window_start: now, attempts: 1 }
            : { attempts: { increment: 1 } },
        });
        const count = await tx.web_push_subscriptions.count({
          where: { user_id: userId },
        });
        if (existing?.user_id !== userId && count >= 10) return "quota";
        if (existing)
          await tx.web_push_subscriptions.delete({
            where: { id: existing.id },
          });
        await tx.web_push_subscriptions.create({
          data: { endpoint, user_id: userId, p256dh, auth: key },
        });
        return "ok";
      },
      { maxWait: 10_000, timeout: 15_000 },
    );
    if (result === "conflict")
      return NextResponse.json(
        { error: "Subscription ownership could not be verified." },
        { status: 409 },
      );
    if (result === "rate" || result === "quota")
      return NextResponse.json(
        {
          error:
            result === "quota"
              ? "Browser limit reached. Remove an existing browser."
              : "Too many registrations. Try again later.",
        },
        { status: 429 },
      );
  } catch (error) {
    const code = (error as { code?: string }).code;
    const transient = [
      "P1001",
      "P1002",
      "P1017",
      "P2024",
      "P2028",
      "P2034",
    ].includes(code ?? "");
    // Never log the endpoint or encryption keys.
    console.error(
      "[web-push] Subscription registration failed",
      code ?? "unknown",
    );
    return NextResponse.json(
      { error: "Could not register browser notifications. Please try again." },
      { status: transient ? 503 : 500 },
    );
  }
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  const userId = (await auth())?.user?.id;
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!isPushEndpoint(body?.endpoint))
    return NextResponse.json(
      { error: "Invalid subscription" },
      { status: 400 },
    );
  const endpoint = new URL(body.endpoint).href;
  const removed = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${endpoint}, 0))::text`;
    const existing = await tx.web_push_subscriptions.findUnique({
      where: { endpoint },
    });
    if (!existing) return true; // Already absent is idempotent.
    if (existing.user_id !== userId) return false;
    await tx.web_push_subscriptions.delete({ where: { id: existing.id } });
    return true;
  });
  return NextResponse.json(
    { success: removed },
    { status: removed ? 200 : 409 },
  );
}
