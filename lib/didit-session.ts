import { getDiditApiKey, parseDiditSessionId } from "@/lib/didit";
import { prisma } from "@/lib/prisma";
import type { DiditSessionParams, DiditSessionResult } from "@/types/kyc-types";

const RESUMABLE_STATUSES = new Set(["in_progress", "pending", "resubmitted"]);

function canResumeResubmitted(notes: string | null | undefined): boolean {
  if (!notes) return true;
  return (
    !notes.includes("Didit node ids unavailable") &&
    !notes.includes("Didit resubmission not applied")
  );
}

function parseStoredSession(
  documentUrl: string | null | undefined,
): { sessionId: string; url: string; sessionToken: string } | null {
  const sessionId = parseDiditSessionId(documentUrl);
  if (!sessionId || !documentUrl) return null;

  const parts = documentUrl.includes(":::") ? documentUrl.split(":::") : [];
  const url =
    parts[1] || `https://verification.didit.me/v3/session/${sessionId}`;
  const sessionToken = parts[2] || "";
  return { sessionId, url, sessionToken };
}

async function resolveApplicantName(
  userId: string,
  fallbackName?: string | null,
): Promise<string> {
  if (fallbackName && fallbackName.trim().length > 0) {
    return fallbackName;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      fullName: true,
      firstName: true,
      lastName: true,
      displayName: true,
      username: true,
    },
  });

  return (
    dbUser?.fullName ||
    (dbUser?.firstName && dbUser?.lastName
      ? `${dbUser.firstName} ${dbUser.lastName}`
      : dbUser?.firstName) ||
    dbUser?.displayName ||
    dbUser?.username ||
    "Refreegerian"
  );
}

/**
 * Finds a resumable Didit session (including admin-requested resubmissions)
 * or creates a new one when no active session exists.
 */
export async function getOrCreateDiditSessionForUser({
  userId,
  callbackUrl,
  forceNew = false,
  requireSessionToken = false,
  fallbackName,
  sourceNote = "Session initialized via Didit",
}: DiditSessionParams): Promise<DiditSessionResult> {
  const existingKyc = await prisma.kyc_verifications.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
  });

  if (existingKyc?.status === "approved") {
    return { ok: false, statusCode: 409, error: "KYC already approved" };
  }

  const isResumable =
    existingKyc &&
    RESUMABLE_STATUSES.has(existingKyc.status) &&
    (existingKyc.status !== "resubmitted" ||
      canResumeResubmitted(existingKyc.verification_notes));

  if (isResumable && !forceNew) {
    const parsed = parseStoredSession(existingKyc.document_url);
    if (parsed && (!requireSessionToken || parsed.sessionToken.length > 0)) {
      return {
        ok: true,
        sessionId: parsed.sessionId,
        sessionToken: parsed.sessionToken,
        url: parsed.url,
        resumed: true,
      };
    }
  }

  await prisma.kyc_verifications.updateMany({
    where: {
      user_id: userId,
      status: { in: ["in_progress", "pending", "resubmitted"] },
    },
    data: {
      status: "abandoned",
      verification_notes: "Superseded by new verification session",
    },
  });

  const apiKey = getDiditApiKey();
  const diditResponse = await fetch(
    "https://verification.didit.me/v3/session/",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        workflow_id: process.env.DIDIT_WORKFLOW_ID || "",
        callback: callbackUrl,
        vendor_data: userId,
      }),
    },
  );

  if (!diditResponse.ok) {
    const errorText = await diditResponse.text();
    console.error("Didit session creation error:", errorText);
    return {
      ok: false,
      statusCode: 502,
      error: "Failed to create verification session",
    };
  }

  const diditData = await diditResponse.json();
  const sessionId =
    typeof diditData.session_id === "string" ? diditData.session_id : "";
  if (!sessionId) {
    console.error("Didit session creation missing session_id:", diditData);
    return {
      ok: false,
      statusCode: 502,
      error: "Failed to create verification session",
    };
  }
  const sessionToken = diditData.session_token || diditData.token || "";
  const verificationUrl =
    diditData.url || `https://verification.didit.me/v3/session/${sessionId}`;

  const resolvedName = await resolveApplicantName(userId, fallbackName);

  await prisma.kyc_verifications.create({
    data: {
      user_id: userId,
      document_type: "didit",
      document_url: `${sessionId}:::${verificationUrl}:::${sessionToken}`,
      status: "in_progress",
      verification_notes: sourceNote,
      full_name: resolvedName,
    },
  });

  return {
    ok: true,
    sessionId,
    sessionToken,
    url: verificationUrl,
    resumed: false,
  };
}
