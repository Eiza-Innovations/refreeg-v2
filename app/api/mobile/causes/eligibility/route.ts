import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import {
  hasBankDetailsCore,
  isProfileCompleteCore,
} from "@/lib/users/profile-core";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const [hasBankInfo, profileStatus, organization] = await Promise.all([
      hasBankDetailsCore(user!.id),
      isProfileCompleteCore(user!.id),
      getOrganizationGate(user!.id, "create"),
    ]);

    return apiSuccess({
      canCreate: hasBankInfo && profileStatus.isComplete && !organization.block,
      verificationMessage: organization.block?.message ?? null,
      hasBankDetails: hasBankInfo,
      isProfileComplete: profileStatus.isComplete,
      missingFields: profileStatus.missingFields,
    });
  } catch (error: any) {
    console.error("Mobile API Cause Eligibility Error:", error);
    return apiError("Internal server error", 500);
  }
}
