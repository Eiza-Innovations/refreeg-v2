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
  const endpoint = body?.endpoint;
  const p256dh = body?.keys?.p256dh;
  const key = body?.keys?.auth;
  if (
    !isPushEndpoint(endpoint) ||
    !isPushKey(p256dh, 65) ||
    !isPushKey(key, 16)
  ) {
    return NextResponse.json(
      { error: "Invalid subscription" },
      { status: 400 },
    );
  }
  try {
    await prisma.$transaction(
      async (tx) => {
        // Preserve account isolation and cascade old delivery jobs on replacement.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${endpoint}, 0))::text`;
        await tx.web_push_subscriptions.deleteMany({
          where: {
            endpoint,
            OR: [
              { user_id: { not: userId } },
              { p256dh: { not: p256dh } },
              { auth: { not: key } },
            ],
          },
        });
        // No read/returning query is needed when the matching row already exists.
        await tx.web_push_subscriptions.createMany({
          data: [{ endpoint, user_id: userId, p256dh, auth: key }],
          skipDuplicates: true,
        });
      },
      { maxWait: 10_000, timeout: 15_000 },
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
  await prisma.web_push_subscriptions.deleteMany({
    where: { user_id: userId, endpoint: body.endpoint },
  });
  return NextResponse.json({ success: true });
}
