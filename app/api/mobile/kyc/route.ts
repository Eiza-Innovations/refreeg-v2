import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { getVerificationStatus } from "@/actions/users/kyc-actions";
import { getOrCreateDiditSessionForUser } from "@/lib/didit-session";
import {
  isOrganizationAccount,
  ORGANIZATION_KYC_MESSAGE,
} from "@/lib/organizations/membership";

const ALLOWED_KYC_CALLBACK_HOSTS = new Set([
  "refreeg.com",
  "www.refreeg.com",
  "apps.refreeg.com",
]);

function isAllowedKycCallbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "refreeg:") return true;
    return (
      parsed.protocol === "https:" &&
      ALLOWED_KYC_CALLBACK_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export async function OPTIONS() {
  return handleCorsPreflight();
}

/**
 * GET /api/mobile/kyc
 * Returns the current KYC verification status for the authenticated user.
 */
export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const status = await getVerificationStatus(user!.id);
    return apiSuccess(status);
  } catch (error: any) {
    console.error("Mobile API Get KYC Status Error:", error);
    return apiError("Internal server error", 500);
  }
}

/**
 * POST /api/mobile/kyc
 *
 * Creates or resumes a Didit verification session for the authenticated mobile user.
 * - If user has an active pending session (< 15 min) and `force_new` is false,
 *   reuses that session to save cost and allow user to continue.
 * - If creating a new session, marks previous pending sessions as 'abandoned'
 *   to preserve audit history.
 * - Rejects if user is already approved (409).
 */
export async function POST(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  const rateLimited = enforceRateLimit(request, {
    namespace: "mobile_kyc_create",
    limit: 5,
    windowMs: 60_000,
    identifier: user!.id,
  });
  if (rateLimited) return rateLimited;

  try {
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    if (await isOrganizationAccount(user!.id)) {
      return apiError(ORGANIZATION_KYC_MESSAGE, 403);
    }

    let callbackUrl = "refreeg://kyc/callback";
    if (body.callback_url !== undefined && body.callback_url !== null) {
      if (
        typeof body.callback_url !== "string" ||
        !isAllowedKycCallbackUrl(body.callback_url.trim())
      ) {
        return apiError("Invalid callback_url", 400);
      }
      callbackUrl = body.callback_url.trim();
    }

    const result = await getOrCreateDiditSessionForUser({
      userId: user!.id,
      callbackUrl,
      forceNew: Boolean(body.force_new),
      fallbackName: user!.fullName || "RefreeG User",
      sourceNote: "Session initialized via RefreeG mobile app",
    });

    if (!result.ok) {
      return apiError(result.error, result.statusCode);
    }

    if (result.resumed) {
      return apiSuccess(
        {
          session_id: result.sessionId,
          session_token: result.sessionToken,
          verification_url: result.url,
          resumed: true,
        },
        200,
      );
    }

    return apiSuccess(
      {
        session_id: result.sessionId,
        session_token: result.sessionToken,
        verification_url: result.url,
      },
      201,
    );
  } catch (error: any) {
    console.error("Mobile API Create KYC Session Error:", error);
    return apiError("Internal server error", 500);
  }
}
