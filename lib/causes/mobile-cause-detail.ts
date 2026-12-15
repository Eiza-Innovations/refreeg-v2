import type { Prisma } from "@prisma/client";
import { listCommentsForCause } from "@/actions/causes/comment-actions";
import { listApprovedProofUpdates } from "@/lib/causes/proof-updates";
import { countDonorsByCause } from "@/lib/donations/donor-counts";
import { prisma } from "@/lib/prisma";
import type { MobileCauseRow } from "@/types/mobile-cause-types";

export const mobileCauseInclude = {
  user: {
    select: {
      fullName: true,
      username: true,
      profilePhoto: true,
      isVerified: true,
    },
  },
  sections: {
    select: { id: true, heading: true, description: true },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.CauseInclude;

const isoDate = (value: Date | null) => value?.toISOString() ?? null;

async function listMobileDonors(causeId: string) {
  const donations = await prisma.donation.findMany({
    where: { causeId, status: "completed" },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      causeId: true,
      amount: true,
      tip_amount: true,
      name: true,
      message: true,
      is_anonymous: true,
      status: true,
      createdAt: true,
    },
  });
  return donations.map((donation) => ({
    id: donation.id,
    cause_id: donation.causeId,
    amount: Number(donation.amount),
    tip_amount: Number(donation.tip_amount ?? 0),
    name: donation.is_anonymous ? "Anonymous" : donation.name,
    message: donation.message,
    is_anonymous: Boolean(donation.is_anonymous),
    status: donation.status,
    created_at: isoDate(donation.createdAt),
  }));
}

async function sumPledged(causeId: string) {
  const pledges = await prisma.pledges.aggregate({
    where: {
      cause_id: causeId,
      status: { in: ["pending", "active", "fulfilled"] },
    },
    _sum: { amount: true },
  });
  return Number(pledges._sum.amount ?? 0);
}

/** The campaign screen payload in the mobile app's snake_case shape. */
export async function buildMobileCauseDetail(cause: MobileCauseRow) {
  // A failing side panel must not take the whole campaign screen down.
  const [donors, donorsCount, comments, proofUpdates, pledged] =
    await Promise.all([
      listMobileDonors(cause.id).catch(() => []),
      countDonorsByCause([cause.id])
        .then((counts) => counts[cause.id] ?? 0)
        .catch(() => 0),
      listCommentsForCause(cause.id).catch(() => []),
      listApprovedProofUpdates(cause.id).catch(() => []),
      sumPledged(cause.id).catch(() => 0),
    ]);

  return {
    id: cause.id,
    user_id: cause.userId,
    title: cause.title,
    slug: cause.slug,
    description: cause.description,
    category: cause.category,
    goal: Number(cause.goal ?? 0),
    raised: Number(cause.raised ?? 0),
    donors_count: donorsCount,
    shared: Number(cause.shared ?? 0),
    status: cause.status,
    rejection_reason: cause.rejectionReason,
    image: cause.image,
    days_active: cause.daysActive,
    created_at: isoDate(cause.createdAt),
    updated_at: isoDate(cause.updatedAt),
    start_date: isoDate(cause.start_date),
    end_date: isoDate(cause.end_date),
    paused: Boolean(cause.paused),
    compliance_paused: Boolean(cause.compliance_paused),
    user: {
      name: cause.user?.fullName || "Anonymous",
      username: cause.user?.username || null,
      profile_photo: cause.user?.profilePhoto || null,
      is_verified: Boolean(cause.user?.isVerified),
    },
    sections: cause.sections,
    multimedia: cause.multimedia || [],
    video_links: cause.videoLinks || [],
    trust_score: cause.trust_score || {
      impact: "B+",
      readability: "A",
      transparency: "High",
    },
    verified_status: cause.verified_status || "pending",
    summary: cause.summary || null,
    location: cause.location || null,
    faqs: cause.faqs || [],
    pledged,
    donors,
    comments,
    proof_updates: proofUpdates,
  };
}
