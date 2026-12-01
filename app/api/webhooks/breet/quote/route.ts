import { NextResponse } from "next/server";
import { getBreetQuote } from "@/lib/payments/breet-quote";
import { parseCryptoAmount } from "@/lib/payments/breet-estimate";
import { getClientIp } from "@/lib/api/client-ip";
import { checkRateLimit } from "@/lib/api/rate-limit";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const amount = parseCryptoAmount(new URL(req.url).searchParams.get("amount"));
  if (process.env.NODE_ENV === "development") {
    console.info("[Breet Runtime Configuration]", {
      environment:
        process.env.BREET_ENV ||
        process.env.NEXT_PUBLIC_BREET_ENV ||
        "production",
      sandboxAllowed: process.env.BREET_ALLOW_SANDBOX === "true",
      appIdConfigured: Boolean(process.env.BREET_APP_ID),
      appSecretConfigured: Boolean(process.env.BREET_APP_SECRET),
      webhookSecretConfigured: Boolean(process.env.BREET_WEBHOOK_SECRET),
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
    });
  }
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
      environment:
        process.env.BREET_ENV ||
        process.env.NEXT_PUBLIC_BREET_ENV ||
        "production",
    });

    return NextResponse.json(
      {
        error: "Conversion estimate temporarily unavailable.",
      },
      { status: 503 },
    );
  }
}
