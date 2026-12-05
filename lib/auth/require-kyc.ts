import { prisma } from "@/lib/prisma";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import type { OrganizationBlock } from "@/types/organization-types";

/** Why this user may not create a campaign or petition, or null when they may. */
export async function getCreationBlock(
  userId: string,
): Promise<OrganizationBlock | null> {
  const organization = await getOrganizationGate(userId, "create");
  if (organization.isOrganization) return organization.block;

  const kycVerification = await prisma.kyc_verifications.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
    select: { status: true },
  });

  if (!kycVerification || kycVerification.status !== "approved") {
    return {
      redirectPath: `/dashboard/settings/kyc?error=kyc_${kycVerification?.status ?? "required"}`,
      message: "Verify your identity before creating.",
    };
  }

  const profile = await prisma.user.findUnique({
    where: { id: userId },
    select: { fullName: true, profilePhoto: true },
  });

  if (!profile?.fullName?.trim() || !profile.profilePhoto) {
    return {
      redirectPath: "/dashboard/settings/profile?error=profile_incomplete",
      message: "Add your name and photo in Settings before creating.",
    };
  }

  return null;
}

export async function requireKycAndProfile(
  userId: string,
): Promise<string | null> {
  return (await getCreationBlock(userId))?.redirectPath ?? null;
}
