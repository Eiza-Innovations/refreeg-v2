import { auth } from "@/lib/auth/auth";
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { wishlistGiftDonorFilter } from "@/lib/wishlist/giving";
import {
  cryptoDonorIds,
  cryptoGivingTotals,
  cryptoPlatformTotals,
  cryptoRaisedByCause,
  listCryptoAmounts,
} from "@/lib/donations/crypto-donations";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const safeCreatorCauseSelect = {
  id: true,
  userId: true,
  title: true,
  slug: true,
  description: true,
  category: true,
  goal: true,
  raised: true,
  shared: true,
  status: true,
  rejectionReason: true,
  image: true,
  daysActive: true,
  start_date: true,
  end_date: true,
  createdAt: true,
  updatedAt: true,
  summary: true,
  location: true,
  compliance_paused: true,
  paused: true,
  verified_status: true,
} satisfies Prisma.CauseSelect;

const loadUserCauses = cache((userId: string) =>
  prisma.cause.findMany({
    where: { userId, deleted_at: null },
    select: safeCreatorCauseSelect,
    orderBy: { createdAt: "desc" },
  }),
);

const loadUserCausesWithRaised = cache(async (userId: string) => {
  const causes = await loadUserCauses(userId);
  const raisedByCause: Record<string, number> = {};
  if (causes.length === 0) return { causes, raisedByCause };

  const causeIds = causes.map((c) => c.id);
  const [grouped, crypto] = await Promise.all([
    prisma.donation.groupBy({
      by: ["causeId"],
      _sum: { amount: true },
      where: { causeId: { in: causeIds }, status: "completed" },
    }),
    cryptoRaisedByCause(causeIds),
  ]);
  for (const d of grouped) {
    raisedByCause[d.causeId] = Number(d._sum.amount || 0);
  }
  for (const [causeId, { amount }] of Object.entries(crypto)) {
    raisedByCause[causeId] = (raisedByCause[causeId] || 0) + amount;
  }
  return { causes, raisedByCause };
});

const loadUserPetitions = cache((userId: string) =>
  prisma.petitions.findMany({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
  }),
);

const loadUserPetitionsWithStats = cache(async (userId: string) => {
  const petitions = await loadUserPetitions(userId);
  const stats: Record<string, { count: number; amount: number }> = {};
  if (petitions.length === 0) return { petitions, stats };

  const grouped = await prisma.signatures.groupBy({
    by: ["petition_id"],
    _count: { petition_id: true },
    _sum: { amount: true },
    where: { petition_id: { in: petitions.map((p) => p.id) } },
  });
  for (const s of grouped) {
    stats[s.petition_id] = {
      count: s._count.petition_id,
      amount: Number(s._sum.amount || 0),
    };
  }
  return { petitions, stats };
});

export async function getDashboardStats(userId: string) {
  try {
    const { causes: allCauses, raisedByCause } =
      await loadUserCausesWithRaised(userId);
    const causes = allCauses.filter((c) => c.status === "approved");

    if (causes.length === 0) {
      return { totalRaised: 0, totalDonors: 0, activeCauses: 0 };
    }

    const causeIds = causes.map((c) => c.id);

    const [donors, cryptoDonors] = await Promise.all([
      prisma.donation.groupBy({
        by: ["userId"],
        where: {
          causeId: { in: causeIds },
          userId: { not: null },
          status: "completed",
        },
      }),
      cryptoDonorIds(causeIds),
    ]);
    const donorIds = new Set([...donors.map((d) => d.userId), ...cryptoDonors]);

    const totalRaised = causeIds.reduce(
      (sum, id) => sum + (raisedByCause[id] || 0),
      0,
    );

    return {
      totalRaised,
      totalDonors: donorIds.size,
      activeCauses: causes.length,
    };
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    return { totalRaised: 0, totalDonors: 0, activeCauses: 0 };
  }
}

export async function getUserDonorGivingStats(
  userId: string,
  email?: string | null,
) {
  try {
    const giftFilter = wishlistGiftDonorFilter(userId, email);
    const [
      donationAgg,
      donations,
      cryptoGiving,
      livePledgesCount,
      wishlistAgg,
      wishlistGifts,
    ] = await Promise.all([
      prisma.donation.aggregate({
        _sum: { amount: true },
        where: { userId, status: "completed" },
      }),
      prisma.donation.findMany({
        where: { userId, status: "completed" },
        select: { causeId: true },
        distinct: ["causeId"],
      }),
      cryptoGivingTotals(userId),
      (prisma as any).pledges
        ? (prisma as any).pledges.count({
            where: { user_id: userId, status: "pending" },
          })
        : Promise.resolve(0),
      prisma.wishlist_contributions.aggregate({
        _sum: { amount: true },
        where: giftFilter,
      }),
      prisma.wishlist_contributions.count({ where: giftFilter }),
    ]);

    const causesGiven =
      Number(donationAgg._sum.amount || 0) + cryptoGiving.amount;
    const wishlistsGiven = Number(wishlistAgg._sum.amount || 0);

    return {
      givenSoFar: causesGiven + wishlistsGiven,
      causesGiven,
      wishlistsGiven,
      campaignsBacked: new Set([
        ...donations.map((d) => d.causeId),
        ...cryptoGiving.causeIds,
      ]).size,
      wishlistGifts: wishlistGifts,
      livePledges: Number(livePledgesCount || 0),
    };
  } catch (error) {
    console.error("Error fetching user donor giving stats:", error);
    throw error;
  }
}

/** Platform-wide donation total for the last 7 days, for the dashboard's "Delivered this week" card. */
export async function getPlatformWeeklyDelivered(): Promise<number> {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const [agg, crypto] = await Promise.all([
    prisma.donation.aggregate({
      _sum: { amount: true },
      where: { status: "completed", createdAt: { gte: sevenDaysAgo } },
    }),
    cryptoPlatformTotals(sevenDaysAgo),
  ]);

  return Number(agg._sum.amount || 0) + crypto.amount;
}

export async function getPlatformWeeklyDeliveredStats(): Promise<{
  amount: number;
  campaignsCount: number;
}> {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const [agg, distinctCauses, crypto] = await Promise.all([
      prisma.donation.aggregate({
        _sum: { amount: true },
        where: { status: "completed", createdAt: { gte: sevenDaysAgo } },
      }),
      prisma.donation.findMany({
        where: { status: "completed", createdAt: { gte: sevenDaysAgo } },
        select: { causeId: true },
        distinct: ["causeId"],
      }),
      cryptoPlatformTotals(sevenDaysAgo),
    ]);

    return {
      amount: Number(agg._sum.amount || 0) + crypto.amount,
      campaignsCount: new Set([
        ...distinctCauses.map((d) => d.causeId),
        ...crypto.causeIds,
      ]).size,
    };
  } catch (error) {
    console.error("Error fetching weekly delivered stats:", error);
    return { amount: 0, campaignsCount: 0 };
  }
}

export async function getDonationTrends(userId: string, days?: number) {
  try {
    const since =
      typeof days === "number" && Number.isFinite(days) && days > 0
        ? new Date(Date.now() - days * 24 * 60 * 60 * 1000)
        : (() => {
            const d = new Date();
            d.setMonth(d.getMonth() - 6);
            return d;
          })();

    const causes = (await loadUserCauses(userId)).filter(
      (c) => c.status === "approved",
    );

    if (causes.length === 0) return [];

    const causeIds = causes.map((cause) => cause.id);

    const [fiat, crypto] = await Promise.all([
      prisma.donation.findMany({
        where: {
          causeId: { in: causeIds },
          status: "completed",
          createdAt: { gte: since },
        },
        select: { amount: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      listCryptoAmounts(causeIds, since),
    ]);
    const donations = [
      ...fiat,
      ...crypto.map((d) => ({
        amount: d.amount_in_naira,
        createdAt: d.created_at,
      })),
    ].sort(
      (a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0),
    );

    const monthlyDonations = donations.reduce(
      (acc, donation) => {
        if (!donation.createdAt) return acc;
        const date = new Date(donation.createdAt);
        const month = date.toLocaleString("default", {
          month: "short",
          year: "numeric",
        });

        if (!acc[month]) {
          acc[month] = 0;
        }
        acc[month] += Number(donation.amount || 0);
        return acc;
      },
      {} as Record<string, number>,
    );

    return Object.entries(monthlyDonations).map(([month, amount]) => ({
      month,
      amount,
    }));
  } catch (error) {
    console.error("Error fetching donation trends:", error);
    return [];
  }
}

export async function getUserCauses(userId: string, status?: string) {
  try {
    const whereClause: Prisma.CauseWhereInput = { userId, deleted_at: null };
    if (status && status !== "all") {
      whereClause.status = status;
    }

    const causes = await prisma.cause.findMany({
      where: whereClause,
      select: safeCreatorCauseSelect,
      orderBy: { createdAt: "desc" },
    });

    return causes;
  } catch (error) {
    console.error("Error fetching user causes:", error);
    return [];
  }
}

export async function getUserCausesWithStats(userId: string) {
  try {
    const { causes, raisedByCause } = await loadUserCausesWithRaised(userId);

    if (causes.length === 0) return [];

    const causeIds = causes.map((c) => c.id);
    const [donationCounts, pendingEdits] = await Promise.all([
      prisma.donation.groupBy({
        by: ["causeId"],
        _count: { _all: true },
        where: { causeId: { in: causeIds }, status: "completed" },
      }),
      prisma.cause_edits.findMany({
        where: { original_cause_id: { in: causeIds }, status: "pending" },
        select: { original_cause_id: true },
      }),
    ]);

    const donorsByCause = Object.fromEntries(
      donationCounts.map((row) => [row.causeId, row._count._all]),
    );
    const pendingEditIds = new Set(
      pendingEdits.map((row) => row.original_cause_id),
    );

    return causes.map((cause) => ({
      ...cause,
      raised: raisedByCause[cause.id] || 0,
      donorsCount: donorsByCause[cause.id] || 0,
      hasPendingEdit: pendingEditIds.has(cause.id),
    }));
  } catch (error) {
    console.error("Error fetching user causes with stats:", error);
    return [];
  }
}

export async function getUserPetitionsWithStats(userId: string) {
  try {
    const { petitions, stats } = await loadUserPetitionsWithStats(userId);

    if (petitions.length === 0) return [];

    return petitions.map((petition) => ({
      ...petition,
      signatures: stats[petition.id]?.count || 0,
    }));
  } catch (error) {
    console.error("Error fetching user petitions with stats:", error);
    return [];
  }
}

export async function getCauseAnalytics(causeId: string) {
  if (!UUID_REGEX.test(causeId)) return null;

  try {
    const cause = await prisma.cause.findFirst({
      where: { id: causeId, deleted_at: null },
      select: { goal: true, shared: true, createdAt: true },
    });

    if (!cause) return null;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [
      fiatAggregate,
      fiatDistinctUsers,
      fiatGuestCount,
      fiatCommentCount,
      fiatRecentDonations,
      fiatRecentComments,
      cryptoAll,
      cryptoRecent,
    ] = await Promise.all([
      prisma.donation.aggregate({
        where: { causeId, status: "completed" },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.donation.groupBy({
        by: ["userId"],
        where: { causeId, status: "completed", userId: { not: null } },
      }),
      prisma.donation.count({
        where: { causeId, status: "completed", userId: null },
      }),
      prisma.donation.count({
        where: {
          causeId,
          status: "completed",
          AND: [{ message: { not: null } }, { message: { not: "" } }],
        },
      }),
      prisma.donation.findMany({
        where: {
          causeId,
          status: "completed",
          createdAt: { gte: thirtyDaysAgo },
        },
        select: { amount: true, createdAt: true },
        take: 5000,
      }),
      prisma.donation.findMany({
        where: {
          causeId,
          status: "completed",
          AND: [{ message: { not: null } }, { message: { not: "" } }],
        },
        select: {
          message: true,
          createdAt: true,
          userId: true,
          is_anonymous: true,
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      listCryptoAmounts([causeId], new Date(0)),
      listCryptoAmounts([causeId], thirtyDaysAgo),
    ]);

    const cryptoTotalAmount = cryptoAll.reduce(
      (sum, d) => sum + Number(d.amount_in_naira || 0),
      0,
    );
    const totalDonations =
      Number(fiatAggregate._sum.amount || 0) + cryptoTotalAmount;

    const identifiedDonorIds = new Set([
      ...fiatDistinctUsers.map((d) => d.userId).filter(Boolean),
      ...cryptoAll.map((d) => d.user_id).filter(Boolean),
    ]);
    const anonymousCryptoCount = cryptoAll.filter((d) => !d.user_id).length;
    const uniqueDonors =
      identifiedDonorIds.size + fiatGuestCount + anonymousCryptoCount;
    const averageDonation =
      uniqueDonors > 0 ? totalDonations / uniqueDonors : 0;

    const goalNum = Number(cause.goal || 0);
    const sharedNum = Number(cause.shared || 0);

    const completionPercentage =
      goalNum > 0 ? (totalDonations / goalNum) * 100 : 0;

    let daysActive = 0;
    if (cause.createdAt) {
      daysActive = Math.ceil(
        (new Date().getTime() - new Date(cause.createdAt).getTime()) /
          (1000 * 60 * 60 * 24),
      );
    }

    const recentDonations = [
      ...fiatRecentDonations,
      ...cryptoRecent.map((d) => ({
        amount: d.amount_in_naira,
        createdAt: d.created_at,
      })),
    ];

    const dailyDonations = recentDonations.reduce(
      (acc, donation) => {
        if (!donation.createdAt) return acc;
        const date = new Date(donation.createdAt).toISOString().split("T")[0];
        acc[date] = (acc[date] || 0) + Number(donation.amount || 0);
        return acc;
      },
      {} as Record<string, number>,
    );

    const dailyDonationsArray = Object.entries(dailyDonations).map(
      ([date, amount]) => ({
        date,
        amount,
      }),
    );

    const engagement = {
      shares: sharedNum,
      comments: fiatCommentCount,
      views: 0,
      conversionRate: sharedNum > 0 ? (uniqueDonors / sharedNum) * 100 : 0,
    };

    return {
      overview: {
        totalDonations,
        totalDonors: uniqueDonors,
        averageDonation,
        completionPercentage,
        daysActive,
      },
      donations: {
        daily: dailyDonationsArray,
      },
      engagement,
      comments: fiatRecentComments
        .filter((d) => d.message && d.message.trim() !== "")
        .map((d) => ({
          message: d.message,
          date: d.createdAt?.toISOString() || "",
          donorId: d.is_anonymous ? null : d.userId,
        })),
    };
  } catch (error) {
    console.error("Error fetching cause analytics:", error);
    return null;
  }
}

export async function getPetitionsSignedCount(userId: string): Promise<number> {
  const session = await auth();
  if (!session?.user?.id || session.user.id !== userId)
    throw new Error("You can only view your own petition signatures.");
  try {
    return await prisma.signatures.count({
      where: { user_id: userId, status: "completed" },
    });
  } catch (error) {
    console.error("Error counting petition signatures:", error);
    throw error;
  }
}

export async function getPetitionDashboardStats(userId: string) {
  try {
    const { petitions: allPetitions, stats } =
      await loadUserPetitionsWithStats(userId);
    const petitions = allPetitions.filter((p) => p.status === "approved");

    if (petitions.length === 0) {
      return {
        totalRaised: 0,
        totalDonors: 0,
        activePetitions: 0,
      };
    }

    const petitionIds = petitions.map((p) => p.id);

    const signers = await prisma.signatures.groupBy({
      by: ["user_id"],
      where: { petition_id: { in: petitionIds }, user_id: { not: null } },
    });

    const totalRaised = petitionIds.reduce(
      (sum, id) => sum + (stats[id]?.amount || 0),
      0,
    );

    return {
      totalRaised,
      totalDonors: signers.length,
      activePetitions: petitions.length,
    };
  } catch (error) {
    console.error("Error fetching petition dashboard stats:", error);
    return {
      totalRaised: 0,
      totalDonors: 0,
      activePetitions: 0,
    };
  }
}

export async function getPetitionSignatureTrends(userId: string) {
  try {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const signatures = await prisma.signatures.findMany({
      where: {
        user_id: userId,
        created_at: { gte: sixMonthsAgo },
      },
      select: { amount: true, created_at: true },
      orderBy: { created_at: "asc" },
    });

    const monthlySignatures = signatures.reduce(
      (acc, signature) => {
        if (!signature.created_at) return acc;
        const date = new Date(signature.created_at);
        const month = date.toLocaleString("default", {
          month: "short",
          year: "numeric",
        });

        if (!acc[month]) {
          acc[month] = 0;
        }
        acc[month] += Number(signature.amount || 0);
        return acc;
      },
      {} as Record<string, number>,
    );

    return Object.entries(monthlySignatures).map(([month, amount]) => ({
      month,
      amount,
    }));
  } catch (error) {
    console.error("Error fetching signature trends:", error);
    return [];
  }
}

export async function getUserPetitions(userId: string, status?: string) {
  try {
    const whereClause: any = { user_id: userId };
    if (status && status !== "all") {
      whereClause.status = status;
    }

    const petitions = await prisma.petitions.findMany({
      where: whereClause,
      orderBy: { created_at: "desc" },
    });

    return petitions;
  } catch (error) {
    console.error("Error fetching user petitions:", error);
    return [];
  }
}

export async function getPetitionAnalytics(petitionId: string) {
  if (!UUID_REGEX.test(petitionId)) return null;

  try {
    const signatures = await prisma.signatures.findMany({
      where: { petition_id: petitionId },
      select: { amount: true, created_at: true, message: true, user_id: true },
    });

    const totalSignatures = signatures.reduce(
      (sum, s) => sum + Number(s.amount || 0),
      0,
    );
    const uniqueSigners = new Set(
      signatures.map((s) => s.user_id).filter(Boolean),
    ).size;
    const averageSignature =
      uniqueSigners > 0 ? totalSignatures / uniqueSigners : 0;

    const petition = await prisma.petitions.findUnique({
      where: { id: petitionId },
      select: { goal: true, shared: true, created_at: true },
    });

    if (!petition) return null;

    const goalNum = Number(petition.goal || 0);
    const sharedNum = Number(petition.shared || 0);

    const completionPercentage =
      goalNum > 0 ? (totalSignatures / goalNum) * 100 : 0;

    let daysActive = 0;
    if (petition.created_at) {
      daysActive = Math.ceil(
        (new Date().getTime() - new Date(petition.created_at).getTime()) /
          (1000 * 60 * 60 * 24),
      );
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const dailySignatures = signatures
      .filter((d) => d.created_at && new Date(d.created_at) >= thirtyDaysAgo)
      .reduce(
        (acc, signature) => {
          const date = new Date(signature.created_at!)
            .toISOString()
            .split("T")[0];
          if (!acc[date]) {
            acc[date] = 0;
          }
          acc[date] += Number(signature.amount || 0);
          return acc;
        },
        {} as Record<string, number>,
      );

    const dailySignaturesArray = Object.entries(dailySignatures).map(
      ([date, amount]) => ({
        date,
        amount,
      }),
    );

    const engagement = {
      shares: sharedNum,
      comments: signatures.filter((s) => s.message && s.message.trim() !== "")
        .length,
      views: 0,
      conversionRate: sharedNum > 0 ? (uniqueSigners / sharedNum) * 100 : 0,
    };

    return {
      overview: {
        totalSignatures,
        totalSigners: uniqueSigners,
        averageSignature,
        completionPercentage,
        daysActive,
      },
      signatures: {
        daily: dailySignaturesArray,
      },
      engagement,
      comments: signatures
        .filter((d) => d.message && d.message.trim() !== "")
        .map((d) => ({
          message: d.message,
          date: d.created_at?.toISOString() || "",
          donorId: d.user_id,
        })),
    };
  } catch (error) {
    console.error("Error fetching petition analytics:", error);
    return null;
  }
}

/** Number of completed donations per cause, for the dashboard cards' "N gave". */
export async function getCauseGiftCounts(
  causeIds: string[],
): Promise<Record<string, number>> {
  if (causeIds.length === 0) return {};
  try {
    const [grouped, crypto] = await Promise.all([
      prisma.donation.groupBy({
        by: ["causeId"],
        _count: { causeId: true },
        where: { causeId: { in: causeIds }, status: "completed" },
      }),
      cryptoRaisedByCause(causeIds),
    ]);
    const counts: Record<string, number> = Object.fromEntries(
      grouped.map((g) => [g.causeId, g._count.causeId]),
    );
    for (const [causeId, { count }] of Object.entries(crypto)) {
      counts[causeId] = (counts[causeId] || 0) + count;
    }
    return counts;
  } catch (error) {
    console.error("Error fetching cause gift counts:", error);
    return {};
  }
}
