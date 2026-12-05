import type { Organization, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Saves details; a renamed or re-registered organisation loses approval in the same transaction. */
export async function updateOrganizationDetails(
  current: Pick<
    Organization,
    "id" | "ownerId" | "name" | "registrationNumber" | "verificationStatus"
  >,
  data: Prisma.OrganizationUpdateInput & {
    name: string;
    registrationNumber?: string | null;
  },
) {
  const resetVerification =
    current.verificationStatus === "approved" &&
    (data.name !== current.name ||
      (data.registrationNumber !== undefined &&
        data.registrationNumber !== current.registrationNumber));

  const [organization] = await prisma.$transaction([
    prisma.organization.update({
      where: { id: current.id },
      data: {
        ...data,
        ...(resetVerification ? { verificationStatus: "unverified" } : {}),
      },
    }),
    ...(resetVerification
      ? [
          prisma.user.update({
            where: { id: current.ownerId },
            data: { isVerified: false },
          }),
        ]
      : []),
  ]);
  return organization as Organization;
}
