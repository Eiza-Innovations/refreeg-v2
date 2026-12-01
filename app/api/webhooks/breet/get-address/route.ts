import { parseCryptoAmount } from "@/lib/payments/breet-estimate";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { prepareBreetCheckout } from "@/lib/payments/breet-prepare-checkout";
import { getClientIp } from "@/lib/api/client-ip";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { causeId, donorId } = body;
    const expectedAmount = parseCryptoAmount(body.amount);
    if (expectedAmount === null)
      return NextResponse.json(
        { error: "Enter at least 15 USDT." },
        { status: 400 },
      );
    const signingSecret = process.env.AUTH_SECRET;
    if (!signingSecret) {
      return NextResponse.json(
        { error: "Crypto checkout is temporarily unavailable" },
        { status: 503 },
      );
    }

    if (!causeId) {
      return NextResponse.json(
        { error: "Missing campaign causeId target parameter" },
        { status: 400 },
      );
    }

    if (typeof causeId !== "string" || !isUuid(causeId)) {
      return NextResponse.json({ error: "Invalid causeId" }, { status: 400 });
    }

    const session = await auth();
    const sessionUserId = session?.user?.id;
    if (donorId && donorId !== "guest" && donorId !== sessionUserId) {
      return NextResponse.json(
        { error: "Donor identity does not match the current session" },
        { status: 403 },
      );
    }
    const verifiedDonorId = sessionUserId || "guest";

    const ip = getClientIp(req.headers) || "unknown";
    const { limited, retryAfterSec } = checkRateLimit(req, {
      namespace: "breet_get_address",
      limit: 10,
      windowMs: 60_000,
      identifier: `${ip}:${verifiedDonorId}`,
    });
    if (limited) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
      );
    }

    const result = await prepareBreetCheckout({
      causeId,
      donorId: sessionUserId || null,
      guestLabel: "guest",
      guestReceiptEmail: body.receiptEmail,
      expectedAmount,
      signingSecret,
    });
    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }
    const { source, address, quote, checkoutToken } = result.data;
    return NextResponse.json(
      { success: true, source, address, quote, checkoutToken },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: any) {
    console.error("Critical Exception:", error);
    return NextResponse.json(
      { error: "Crypto checkout could not be prepared" },
      { status: 500 },
    );
  }
}
