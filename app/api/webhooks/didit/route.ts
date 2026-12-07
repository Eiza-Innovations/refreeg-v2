import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { processDiditDecisionPayload } from "@/lib/didit-processing";

function safeEqualHex(provided: string, expected: string): boolean {
  const a = Buffer.from(provided.trim().toLowerCase(), "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = sortKeys((value as Record<string, unknown>)[key]);
        return acc;
      }, {});
  }
  return value;
}

/**
 * Didit signs every delivery with X-Signature (raw body) and X-Signature-V2
 * (sorted-key JSON). x-didit-signature is kept for older test tooling.
 * One valid header is enough.
 */
function hasValidSignature(
  request: Request,
  rawBody: string,
  secret: string,
): boolean {
  const hmac = (payload: string) =>
    createHmac("sha256", secret).update(payload).digest("hex");

  const rawExpected = hmac(rawBody);
  for (const name of ["x-signature", "x-didit-signature"]) {
    const provided = (request.headers.get(name) || "")
      .replace(/^sha256=/i, "")
      .trim();
    if (provided && safeEqualHex(provided, rawExpected)) return true;
  }

  const v2 = (request.headers.get("x-signature-v2") || "").trim();
  if (v2) {
    try {
      const canonical = JSON.stringify(sortKeys(JSON.parse(rawBody)));
      if (safeEqualHex(v2, hmac(canonical))) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const secret = process.env.DIDIT_WEBHOOK_SECRET;

    if (secret) {
      if (!hasValidSignature(request, rawBody, secret)) {
        console.warn(
          "[Didit Webhook] Signature verification failed. Headers present:",
          ["x-signature", "x-signature-v2", "x-didit-signature"]
            .filter((name) => request.headers.get(name))
            .join(", ") || "none",
        );
        return NextResponse.json(
          { error: "Invalid signature" },
          { status: 401 },
        );
      }
    } else if (process.env.NODE_ENV === "production") {
      console.error(
        "[Didit Webhook] DIDIT_WEBHOOK_SECRET is not configured; rejecting webhook",
      );
      return NextResponse.json(
        { error: "Webhook not configured" },
        { status: 503 },
      );
    } else {
      console.warn(
        "[Didit Webhook] DIDIT_WEBHOOK_SECRET not set; skipping signature check outside production",
      );
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    console.log(
      "[Didit Webhook] Event received:",
      String(body.webhook_type || "untyped"),
      String(
        body.status ||
          ((body.data as Record<string, unknown> | undefined)?.status ?? ""),
      ),
    );

    const result = await processDiditDecisionPayload(body);
    return NextResponse.json(result.body, { status: result.statusCode });
  } catch (error) {
    console.error("Didit webhook error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
