import { prisma } from "@/lib/prisma";
import type { OrganizationGate } from "@/types/organization-types";

const KYC_PATH = "/dashboard/settings/kyc";

const blocked = (redirectPath: string, message: string): OrganizationGate => ({
  isOrganization: true,
  block: { redirectPath, message },
});

/** What stops an organisation account from creating or from saving a payout account. */
export async function getOrganizationGate(
  userId: string,
  action: "create" | "payout",
): Promise<OrganizationGate> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { accountType: true },
  });
  if (user?.accountType !== "organization") {
    return { isOrganization: false, block: null };
  }

  const membership = await prisma.organizationMember.findFirst({
    where: { userId },
    select: {
      role: true,
      organization: { select: { verificationStatus: true } },
    },
    orderBy: { joinedAt: "asc" },
  });
  if (!membership) {
    return blocked("/onboarding", "Finish setting up your organisation first.");
  }

  const status = membership.organization.verificationStatus;
  if (status === "pending") {
    return blocked(
      `${KYC_PATH}?error=kyc_pending`,
      "Your organisation's documents are still under review.",
    );
  }
  if (status === "rejected") {
    return blocked(
      `${KYC_PATH}?error=kyc_rejected`,
      "Your organisation's verification was rejected. Resubmit the documents.",
    );
  }
  if (status !== "approved") {
    return blocked(
      `${KYC_PATH}?error=kyc_required`,
      "Verify your organisation first.",
    );
  }
  if (action === "create" && membership.role === "viewer") {
    return blocked(
      `${KYC_PATH}?error=org_viewer`,
      "Viewers cannot create for the organisation. Ask an admin to change your role.",
    );
  }

  return { isOrganization: true, block: null };
}
