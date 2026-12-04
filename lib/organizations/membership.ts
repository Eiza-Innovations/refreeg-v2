import { prisma } from "@/lib/prisma";

export const MANAGER_ROLES = ["owner", "admin"];

/** The workspace a user acts for: the one they joined first. */
export function findPrimaryMembership(userId: string) {
  return prisma.organizationMember.findFirst({
    where: { userId },
    include: { organization: true },
    orderBy: { joinedAt: "asc" },
  });
}

/** Accounts that individual identity checks still apply to. */
export const notOrganizationAccount = {
  OR: [{ accountType: null }, { accountType: { not: "organization" } }],
};

export const ORGANIZATION_KYC_MESSAGE =
  "Organisations verify with company documents.";

export async function isOrganizationAccount(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { accountType: true },
  });
  return user?.accountType === "organization";
}
