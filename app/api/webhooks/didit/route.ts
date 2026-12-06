import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { processDiditDecisionPayload } from "@/lib/didit-processing";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const secret = process.env.DIDIT_WEBHOOK_SECRET;

    if (secret) {
      const provided = (request.headers.get("x-didit-signature") || "")
        .replace(/^sha256=/i, "")
        .trim();
      const expected = createHmac("sha256", secret)
        .update(rawBody)
        .digest("hex");
      const providedBuf = Buffer.from(provided, "utf8");
      const expectedBuf = Buffer.from(expected, "utf8");
      if (
        !provided ||
        providedBuf.length !== expectedBuf.length ||
        !timingSafeEqual(providedBuf, expectedBuf)
      ) {
        console.warn("[Didit Webhook] Signature verification failed");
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
