import { NextRequest, NextResponse } from "next/server";
import { assertCronAuthorized } from "@/lib/api/cron-auth";
import { cleanupWebPushDeliveries } from "@/lib/notifications/web-push-delivery";

export const dynamic = "force-dynamic";

/** Optional operational trigger; the EC2 worker already runs maintenance. */
export async function POST(request: NextRequest) {
  const denied = assertCronAuthorized(request);
  if (denied) return denied;
  try {
    return NextResponse.json({
      success: true,
      report: await cleanupWebPushDeliveries(),
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Web push maintenance failed" },
      { status: 500 },
    );
  }
}
