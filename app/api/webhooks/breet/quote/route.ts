import { NextResponse } from "next/server";
import { getBreetEnv } from "@/lib/payments/breet";
import { getBreetQuote } from "@/lib/payments/breet-quote";
import { parseCryptoAmount } from "@/lib/payments/breet-estimate";
import { getClientIp } from "@/lib/api/client-ip";
import { checkRateLimit } from "@/lib/api/rate-limit";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const amount = parseCryptoAmount(new URL(req.url).searchParams.get("amount"));
  if (amount === null)
    return NextResponse.json(
      { error: "Enter at least 15 USDT, with up to six decimal places." },
      { status: 400 },
    );
  const { limited, retryAfterSec } = checkRateLimit(req, {
    namespace: "breet_quote",
    limit: 20,
    windowMs: 60000,
    identifier: getClientIp(req.headers) || "unknown",
  });
  if (limited)
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
    );
  try {
    return NextResponse.json(await getBreetQuote(amount), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Breet] Conversion estimate failed:", {
      message: error instanceof Error ? error.message : "Unknown error",
      environment: getBreetEnv(),
    });

    return NextResponse.json(
      {
        error: "Conversion estimate temporarily unavailable.",
      },
      { status: 503 },
    );
  }
}
