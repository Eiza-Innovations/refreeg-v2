import { listCryptoAmounts } from "@/lib/donations/crypto-donations";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";

/**
 * Loads cause analytics after the caller has already verified authorization.
 */
export async function loadCauseAnalytics(causeId: string) {
  if (!isUuid(causeId)) return null;

  try {
    const cause = await prisma.cause.findUnique({
      where: { id: causeId },
      select: { goal: true, shared: true, createdAt: true },
    });

    if (!cause) return null;

    const [fiat, crypto] = await Promise.all([
      prisma.donation.findMany({
        where: { causeId, status: "completed" },
        select: { amount: true, createdAt: true, message: true, userId: true },
      }),
      listCryptoAmounts([causeId], new Date(0)),
    ]);

    const donations = [
      ...fiat,
      ...crypto.map((d) => ({
        amount: d.amount_in_naira,
        createdAt: d.created_at,
        message: null,
        userId: d.user_id,
      })),
    ];

    const totalDonations = donations.reduce(
      (sum, d) => sum + Number(d.amount || 0),
      0,
    );
    const uniqueDonors = new Set(donations.map((d) => d.userId).filter(Boolean))
      .size;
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

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const dailyDonations = donations
      .filter((d) => d.createdAt && new Date(d.createdAt) >= thirtyDaysAgo)
      .reduce(
        (acc, donation) => {
          const date = new Date(donation.createdAt!)
            .toISOString()
            .split("T")[0];
          acc[date] = (acc[date] || 0) + Number(donation.amount || 0);
          return acc;
        },
        {} as Record<string, number>,
      );

    const dailyDonationsArray = Object.entries(dailyDonations).map(
      ([date, amount]) => ({ date, amount }),
    );

    const commentedDonations = donations.filter(
      (d) => d.message && d.message.trim() !== "",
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
        comments: commentedDonations.length,
        views: 0,
        conversionRate: sharedNum > 0 ? (uniqueDonors / sharedNum) * 100 : 0,
      },
      comments: commentedDonations.map((d) => ({
        message: d.message,
        date: d.createdAt?.toISOString() || "",
        donorId: d.userId,
      })),
    };
  } catch (error) {
    console.error("Error fetching cause analytics:", error);
    return null;
  }
}
