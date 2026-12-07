import { revalidateTag } from "next/cache";
import { kycQueueCacheTag } from "@/lib/kyc-review";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session-user";
import { prisma } from "@/lib/prisma";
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

    const apiKey =
      process.env.DIDIT_API_KEY || process.env.DIDIT_CLIENT_SECRET || "";
    const origin =
      request.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000";

    const existingPendingKyc = await prisma.kyc_verifications.findFirst({
      where: {
        user_id: user.id,
        document_type: "didit",
        status: { in: ["pending", "in_progress"] },
      },
      orderBy: { created_at: "desc" },
    });

    if (existingPendingKyc) {
      if (existingPendingKyc.document_url?.includes(":::")) {
        console.log(`[Didit] Resuming existing session for user ${user.id}`);

        const parts = existingPendingKyc.document_url.split(":::");
        const sid = parts[0];
        const sessionUrl = parts[1];

        return NextResponse.json({
          session_id: sid,
          url: sessionUrl,
        });
      } else {
        console.log(
          `[Didit] Deleting legacy unsyncable session for user ${user.id}`,
        );
        await prisma.kyc_verifications.delete({
          where: { id: existingPendingKyc.id },
        });
      }
    }

    const response = await fetch("https://verification.didit.me/v3/session/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        workflow_id: process.env.DIDIT_WORKFLOW_ID || "",
        callback: `${origin}/dashboard/settings/kyc-setup`,
        vendor_data: user.id,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Didit session error:", errorText);
      return NextResponse.json(
        { error: "Failed to create Didit session" },
        { status: response.status },
      );
    }

    const data = await response.json();
    const sessionId = data.session_id;
    const sessionUrl =
      data.url || `https://verification.didit.me/v3/session/${sessionId}`;

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        fullName: true,
        firstName: true,
        lastName: true,
        displayName: true,
        username: true,
      },
    });

    const resolvedName =
      dbUser?.fullName ||
      (dbUser?.firstName && dbUser?.lastName
        ? `${dbUser.firstName} ${dbUser.lastName}`
        : dbUser?.firstName) ||
      dbUser?.displayName ||
      user.name ||
      dbUser?.username ||
      "Refreegerian";

    await prisma.kyc_verifications.create({
      data: {
        user_id: user.id,
        document_type: "didit",
        document_url: `${sessionId}:::${sessionUrl}`,
        status: "in_progress",
        verification_notes: "Session initialized via Didit",
        full_name: resolvedName,
      },
    });

    revalidateTag(kycQueueCacheTag);
    return NextResponse.json({ session_id: sessionId, url: sessionUrl });
  } catch (error) {
    console.error("Error creating Didit session:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
