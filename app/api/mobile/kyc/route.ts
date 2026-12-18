import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { getOrCreateDiditSessionForUser } from "@/lib/didit-session";
import {
  getVerificationStatusCore,
  isAllowedKycCallbackUrl,
} from "@/lib/kyc/verification-status";
import {
  isOrganizationAccount,
  ORGANIZATION_KYC_MESSAGE,
} from "@/lib/organizations/membership";

export async function OPTIONS() {
  return handleCorsPreflight();
}

/**
 * GET /api/mobile/kyc
 * Returns the current KYC verification status for the authenticated mobile user.
 */
export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const result = await getVerificationStatusCore(user!.id);
    if (result.error) {
      return apiError(result.error, 400);
    }
    return apiSuccess({ status: result.status });
  } catch (error: unknown) {
    console.error("Mobile API Get KYC Status Error:", error);
    return apiError("Failed to load verification status", 500);
  }
}

/**
 * POST /api/mobile/kyc
 *
 * Creates or resumes a Didit verification session for the authenticated mobile user.
 * Requires a `session_token` for native SDK launch.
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
    let body: Record<string, unknown> = {};
    try {
      const raw = await request.text();
      if (raw.trim()) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          body = parsed as Record<string, unknown>;
        } else {
          return apiError("Invalid JSON body", 400);
        }
      }
    } catch {
      return apiError("Invalid JSON body", 400);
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
      requireSessionToken: true,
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
  } catch (error: unknown) {
    console.error("Mobile API Create KYC Session Error:", error);
    return apiError("Failed to initialize verification session", 500);
  }
}
