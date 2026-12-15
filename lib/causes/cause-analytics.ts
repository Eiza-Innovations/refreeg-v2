import { listCryptoAmounts } from "@/lib/donations/crypto-donations";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";

/**
 * Loads cause analytics after the caller has already verified authorization.
 */
export async function loadCauseAnalytics(causeId: string) {
  if (!isUuid(causeId)) return null;

  try {
    const cause = await prisma.cause.findFirst({
      where: { id: causeId, deleted_at: null },
      select: { goal: true, shared: true, createdAt: true },
    });

    if (!cause) return null;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const completedFiatWhere = { causeId, status: "completed" } as const;
    const withMessageWhere = {
      ...completedFiatWhere,
      AND: [{ message: { not: null } }, { message: { not: "" } }],
    };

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
        where: completedFiatWhere,
        _sum: { amount: true },
      }),
      prisma.donation.groupBy({
        by: ["userId"],
        where: { ...completedFiatWhere, userId: { not: null } },
      }),
      prisma.donation.count({
        where: { ...completedFiatWhere, userId: null },
      }),
      prisma.donation.count({
        where: withMessageWhere,
      }),
      prisma.donation.findMany({
        where: {
          ...completedFiatWhere,
          createdAt: { gte: thirtyDaysAgo },
        },
        select: { amount: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 5000,
      }),
      prisma.donation.findMany({
        where: withMessageWhere,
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
        (Date.now() - new Date(cause.createdAt).getTime()) /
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
      ([date, amount]) => ({ date, amount }),
    );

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
      engagement: {
        shares: sharedNum,
        comments: fiatCommentCount,
        views: 0,
        conversionRate: sharedNum > 0 ? (uniqueDonors / sharedNum) * 100 : 0,
      },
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
