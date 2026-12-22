import { NextResponse } from "next/server";
import { isPushKey } from "@/lib/notifications/web-push-endpoint";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The application server key is public; private VAPID values stay server-side. */
export async function GET() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const headers = { "Cache-Control": "no-store" };
  if (
    !isPushKey(publicKey, 65) ||
    !process.env.VAPID_PRIVATE_KEY ||
    !process.env.VAPID_SUBJECT
  ) {
    return NextResponse.json(
      { error: "Browser push is not configured." },
      { status: 503, headers },
    );
  }
  return NextResponse.json({ publicKey }, { headers });
}
