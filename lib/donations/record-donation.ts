import type { Prisma } from "@prisma/client";
import { addToRaised } from "@/lib/donations/add-to-raised";
import { syncMilestoneRequirementsSafely } from "@/lib/causes/proof-milestones";
import { recordCampaignFunding } from "@/lib/notifications/web-push-events";
import { prisma } from "@/lib/prisma";

/** Writes a confirmed gift and its effect on the campaign. Sends nothing. */
export async function recordDonation(
  data: Prisma.DonationUncheckedCreateInput,
  notify = true,
) {
  const donation = await prisma.$transaction(async (tx) => {
    const created = await tx.donation.create({ data });

    const cause = await addToRaised(tx, data.causeId, data.amount);
    if (notify && (created.status ?? data.status) === "completed")
      await recordCampaignFunding(
        tx,
        cause,
        `donation:${created.id}`,
        Number(data.amount),
      );

    return created;
  });

  await syncMilestoneRequirementsSafely(data.causeId);
  return donation;
}
