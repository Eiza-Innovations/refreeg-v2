import { isProfileComplete } from "@/lib/users/profile-completeness";
import { prisma } from "@/lib/prisma";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import type { OrganizationBlock } from "@/types/organization-types";

export async function getLatestKycStatus(
  userId: string,
): Promise<string | null> {
  const kycVerification = await prisma.kyc_verifications.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
    select: { status: true },
  });
  return kycVerification?.status ?? null;
}

export function getIndividualKycBlockMessage(
  status: string | null,
): string | null {
  if (status === "approved") return null;
  if (status === "pending") {
    return "Your identity verification is still under review.";
  }
  if (status === "rejected") {
    return "Your identity verification was rejected. Please resubmit your KYC.";
  }
  return "Verify your identity (KYC) before creating a cause.";
}

export async function getCreationBlock(
  userId: string,
): Promise<OrganizationBlock | null> {
  const organization = await getOrganizationGate(userId, "create");
  if (organization.isOrganization) return organization.block;

  const kycStatus = await getLatestKycStatus(userId);

  if (kycStatus !== "approved") {
    return {
      redirectPath: `/dashboard/settings/kyc?error=kyc_${kycStatus ?? "required"}`,
      message: "Verify your identity before creating.",
    };
  }

  const profile = await prisma.user.findUnique({
    where: { id: userId },
    select: { fullName: true, profilePhoto: true },
  });

  if (!isProfileComplete(profile?.fullName, profile?.profilePhoto)) {
    return {
      redirectPath: "/dashboard/profile/edit?error=profile_incomplete",
      message: "Add your name and photo before creating.",
    };
  }

  return null;
}

export async function requireKycAndProfile(
  userId: string,
): Promise<string | null> {
  return (await getCreationBlock(userId))?.redirectPath ?? null;
}
