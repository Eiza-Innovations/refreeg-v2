import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session-user";
import { getOrCreateDiditSessionForUser } from "@/lib/didit-session";
import { kycQueueCacheTag } from "@/lib/kyc-review";
import {
  isOrganizationAccount,
  ORGANIZATION_KYC_MESSAGE,
} from "@/lib/organizations/membership";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (await isOrganizationAccount(user.id)) {
      return NextResponse.json(
        { error: ORGANIZATION_KYC_MESSAGE },
        { status: 403 },
      );
    }

    const origin =
      request.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000";

    const result = await getOrCreateDiditSessionForUser({
      userId: user.id,
      callbackUrl: `${origin}/dashboard/settings/kyc-setup`,
      fallbackName: user.name,
      sourceNote: "Session initialized via Didit",
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.statusCode },
      );
    }

    if (!result.resumed) {
      revalidateTag(kycQueueCacheTag);
    }

    return NextResponse.json({
      session_id: result.sessionId,
      url: result.url,
    });
  } catch (error) {
    console.error("Error creating Didit session:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
