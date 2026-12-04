import { prisma } from "@/lib/prisma";

/** A renamed or re-registered organisation has to be reviewed again. */
export async function resetOrganizationVerification(
  organizationId: string,
  ownerId: string,
) {
  await prisma.$transaction([
    prisma.organization.update({
      where: { id: organizationId },
      data: { verificationStatus: "unverified" },
    }),
    prisma.user.update({
      where: { id: ownerId },
      data: { isVerified: false },
    }),
  ]);
}
