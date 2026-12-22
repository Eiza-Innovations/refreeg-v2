import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { defaultWebPushPreferences } from "@/lib/notifications/web-push-policy";
import { webPushPreferencesSchema } from "@/lib/schemas/web-push-preferences.schema";

export async function GET() {
  const userId = (await auth())?.user?.id;
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const prefs = await prisma.web_push_preferences.findUnique({
    where: { user_id: userId },
  });
  return NextResponse.json(prefs ?? defaultWebPushPreferences, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function PATCH(request: NextRequest) {
  const userId = (await auth())?.user?.id;
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = webPushPreferencesSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: "Invalid notification preferences" },
      { status: 400 },
    );
  const result = await prisma.$transaction(async (tx) => {
    const prefs = await tx.web_push_preferences.upsert({
      where: { user_id: userId },
      create: { user_id: userId, ...parsed.data },
      update: parsed.data,
    });
    if (parsed.data.quiet_hours === false) {
      // Wake delayed jobs; keep retry timing for jobs which actually failed.
      await tx.web_push_deliveries.updateMany({
        where: {
          subscription: { user_id: userId },
          status: "pending",
          last_error: "Quiet hours",
          lease_token: null,
        },
        data: { next_attempt_at: new Date() },
      });
    }
    return prefs;
  });
  return NextResponse.json(result);
}
