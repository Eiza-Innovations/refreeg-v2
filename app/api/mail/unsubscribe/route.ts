import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { appUrl } from "@/lib/email/announcement-content";
import { isValidUnsubscribeToken } from "@/lib/email/unsubscribe-token";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

const RATE_LIMIT = {
  namespace: "mail-unsubscribe",
  limit: 20,
  windowMs: 60_000,
};

const pageUrl = (params: URLSearchParams) =>
  `${appUrl()}/unsubscribe?${params.toString()}`;

/**
 * Opening the link never unsubscribes: mail scanners open every link, so GET
 * only leads to the confirmation page.
 */
export function GET(request: NextRequest) {
  return NextResponse.redirect(pageUrl(request.nextUrl.searchParams), 303);
}

/**
 * Two callers: Gmail/Yahoo one-click (RFC 8058, no `action` field, expects a
 * plain 200) and the /unsubscribe page form (`action` field, gets redirected
 * back with the result).
 */
export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request, RATE_LIMIT);
  if (limited) return limited;

  const userId = request.nextUrl.searchParams.get("u");
  const token = request.nextUrl.searchParams.get("t") ?? "";
  if (!isUuid(userId) || !isValidUnsubscribeToken(userId, token)) {
    return NextResponse.json(
      { error: "This unsubscribe link is not valid" },
      { status: 400 },
    );
  }

  const form = await request.formData().catch(() => null);
  const action = form?.get("action");
  const subscribe = action === "resubscribe";

  try {
    const result = await prisma.user.updateMany({
      where: { id: userId },
      data: {
        marketing_emails: subscribe,
        marketing_emails_updated_at: new Date(),
      },
    });
    if (result.count === 0) {
      return NextResponse.json(
        { error: "This account no longer exists" },
        { status: 404 },
      );
    }
  } catch (error) {
    console.error("[unsubscribe] Update failed:", error);
    return NextResponse.json(
      { error: "Could not update your email settings" },
      { status: 500 },
    );
  }

  if (!action) return NextResponse.json({ success: true });

  const params = new URLSearchParams(request.nextUrl.searchParams);
  params.set("done", subscribe ? "resubscribed" : "unsubscribed");
  return NextResponse.redirect(pageUrl(params), 303);
}
