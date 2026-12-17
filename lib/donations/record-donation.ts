import type { Prisma } from "@prisma/client";
import { syncMilestoneRequirementsSafely } from "@/lib/causes/proof-milestones";
import { prisma } from "@/lib/prisma";

/** Writes a confirmed gift and its effect on the campaign. Sends nothing. */
export async function recordDonation(
  data: Prisma.DonationUncheckedCreateInput,
) {
  const donation = await prisma.$transaction(async (tx) => {
    const created = await tx.donation.create({ data });

    await tx.cause.update({
      where: { id: data.causeId },
      data: { raised: { increment: data.amount } },
    });

    return created;
  });

  await syncMilestoneRequirementsSafely(data.causeId);
  return donation;
}
