import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import {
  hasBankDetailsCore,
  isProfileCompleteCore,
} from "@/lib/users/profile-core";
import {
  getIndividualKycBlockMessage,
  getLatestKycStatus,
} from "@/lib/auth/require-kyc";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const [hasBankInfo, profileStatus, organization, kycStatus] =
      await Promise.all([
        hasBankDetailsCore(user!.id),
        isProfileCompleteCore(user!.id),
        getOrganizationGate(user!.id, "create"),
        getLatestKycStatus(user!.id),
      ]);

    const isKycVerified = organization.isOrganization
      ? !organization.block
      : kycStatus === "approved";
    const verificationMessage =
      organization.block?.message ??
      (organization.isOrganization
        ? null
        : getIndividualKycBlockMessage(kycStatus));

    return apiSuccess({
      canCreate:
        hasBankInfo &&
        profileStatus.isComplete &&
        isKycVerified &&
        !organization.block,
      verificationMessage,
      hasBankDetails: hasBankInfo,
      isProfileComplete: profileStatus.isComplete,
      isKycVerified,
      missingFields: profileStatus.missingFields,
    });
  } catch (error: any) {
    console.error("Mobile API Cause Eligibility Error:", error);
    return apiError("Internal server error", 500);
  }
}
