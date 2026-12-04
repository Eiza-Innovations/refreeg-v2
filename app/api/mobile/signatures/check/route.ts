import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { hasSignedWithEmail } from "@/lib/petitions/create-signature";
import { isUuid } from "@/lib/uuid";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  try {
    // Answers about any email, so slow down anyone working through a list.
    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_signatures_check",
      limit: 30,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const { searchParams } = new URL(request.url);
    const petitionId = searchParams.get("petitionId");
    const email = searchParams.get("email");

    if (!petitionId || !email) {
      return apiError("Missing required parameters (petitionId, email)", 400);
    }

    if (!isUuid(petitionId)) {
      return apiError("Invalid petitionId format", 400);
    }

    const hasSigned = await hasSignedWithEmail(petitionId, email);

    return apiSuccess({ hasSigned });
  } catch (error) {
    console.error("Mobile API Check Signature Error:", error);
    return apiError("Internal server error", 500);
  }
}
