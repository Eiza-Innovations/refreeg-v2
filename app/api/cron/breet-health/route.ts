import { NextRequest, NextResponse } from "next/server";
import { assertCronAuthorized } from "@/lib/api/cron-auth";
import { breetHealth } from "@/lib/payments/breet-report";

export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET)
    return NextResponse.json(
      { error: "Cron secret required" },
      { status: 503 },
    );
  const denied = assertCronAuthorized(request);
  if (denied) return denied;
  try {
    const health = await breetHealth();
    return NextResponse.json(health, {
      status: health.unhealthy ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Health check unavailable" },
      { status: 503 },
    );
  }
}
