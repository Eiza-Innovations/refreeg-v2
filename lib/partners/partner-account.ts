import "server-only";
import { toNum } from "@/lib/partners/partner-utils";
import { prisma } from "@/lib/prisma";

export async function resolvePartnerForUser(
  userId: string,
  email?: string | null,
) {
  const normalizedEmail = email?.trim().toLowerCase();
  const partner = await prisma.partnerAccount.findFirst({
    where: {
      AND: [
        { status: { notIn: ["pending_approval", "rejected"] } },
        normalizedEmail
          ? {
              OR: [
                { userId },
                {
                  AND: [
                    { userId: null },
                    {
                      contactEmail: {
                        equals: normalizedEmail,
                        mode: "insensitive",
                      },
                    },
                  ],
                },
              ],
            }
          : { userId },
      ],
    },
  });

  if (!partner) return null;

  if (!partner.userId) {
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { emailVerified: true },
    });
    if (!dbUser?.emailVerified) {
      return null;
    }
    const available = toNum(partner.creditsIssued) - toNum(partner.creditsUsed);
    return prisma.partnerAccount.update({
      where: { id: partner.id },
      data: {
        userId,
        status:
          partner.status === "invited"
            ? available <= 0
              ? "exhausted"
              : "active"
            : partner.status,
      },
    });
  }

  if (partner.userId !== userId) {
    return null;
  }

  if (partner.status === "invited") {
    const available = toNum(partner.creditsIssued) - toNum(partner.creditsUsed);
    return prisma.partnerAccount.update({
      where: { id: partner.id },
      data: { status: available <= 0 ? "exhausted" : "active" },
    });
  }

  return partner;
}
