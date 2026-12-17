import type { Prisma } from "@prisma/client";
import { addToRaised } from "@/lib/donations/add-to-raised";
import { syncMilestoneRequirementsSafely } from "@/lib/causes/proof-milestones";
import { prisma } from "@/lib/prisma";

/** Writes a confirmed gift and its effect on the campaign. Sends nothing. */
export async function recordDonation(
  data: Prisma.DonationUncheckedCreateInput,
) {
  const donation = await prisma.$transaction(async (tx) => {
    const created = await tx.donation.create({ data });

    await addToRaised(tx, data.causeId, data.amount);

    return created;
  });

  await syncMilestoneRequirementsSafely(data.causeId);
  return donation;
}
