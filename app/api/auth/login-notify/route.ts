import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  hasValidInternalSecret,
  notifyNewDeviceLogin,
} from "@/lib/auth/login-notify";

export async function POST(req: Request) {
  try {
    const rateLimited = enforceRateLimit(req, {
      namespace: "auth-login-notify",
      limit: 20,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    if (!hasValidInternalSecret(req.headers.get("x-internal-secret"))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const payload =
      body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const { email, userName, loginTime, device, userAgent } = payload;

    if (
      typeof email !== "string" ||
      typeof userName !== "string" ||
      !email.trim() ||
      !userName.trim()
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    await notifyNewDeviceLogin({
      email: email.trim().toLowerCase(),
      userName: userName.trim(),
      loginTime: typeof loginTime === "string" ? loginTime : undefined,
      device: typeof device === "string" ? device : undefined,
      userAgent: typeof userAgent === "string" ? userAgent : null,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Login notify error:", error);
    return NextResponse.json(
      { error: "Failed to process notification" },
      { status: 500 },
    );
  }
}
