"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import type {
  Donation,
  DonationWithCause,
  DonationFormData,
  PaymentProviderType,
} from "@/types";
import { recordEventCore as recordEvent } from "@/lib/rewards/reward-core";
import { internalApiHeaders } from "@/lib/api/internal-api";
import { resolvePublicDisplayName } from "@/lib/users/display-name";
import { sendCauseDonationEmails } from "@/lib/payments/cause-donation-emails";
import { syncMilestoneRequirements } from "@/lib/causes/proof-milestones";
import {
  cryptoGivingSummary,
  listCryptoDonationsForCause,
  listCryptoDonationsForUser,
} from "@/lib/donations/crypto-donations";

const mapPrismaToDonation = (d: any): Donation => ({
  ...d,
  amount: Number(d.amount),
  tip_amount: d.tip_amount ? Number(d.tip_amount) : 0,
  created_at:
    d.createdAt instanceof Date ? d.createdAt.toISOString() : d.createdAt,
});

export async function createDonation(
  causeId: string,
  userId: string | null,
  donationData: DonationFormData,
  tipAmount: number = 0,
  paystackReference?: string | null,
  paymentProvider: PaymentProviderType = "paystack",
  referrerCode?: string | null,
): Promise<Donation> {
  const donationAmount =
    typeof donationData.amount === "string"
      ? Number.parseFloat(donationData.amount)
      : donationData.amount;

  const finalTipAmount =
    tipAmount > 0 ? tipAmount : donationData.tip_amount || 0;

  let effectiveAnonymous =
    String(donationData.isAnonymous).toLocaleLowerCase() === "true";
  let effectiveName = donationData.name;

  if (userId) {
    const donorProfile = await prisma.user?.findUnique({
      where: { id: userId },
      select: {
        displayName: true,
        fullName: true,
        username: true,
        donationPreference: true,
      },
    });
    if (donorProfile) {
      if (donorProfile.donationPreference === "anonymous") {
        effectiveAnonymous = true;
      }
      if (!effectiveAnonymous) {
        effectiveName = resolvePublicDisplayName(
          donorProfile,
          donationData.name || "Supporter",
        );
      }
    }
  }

  let data;
  try {
    if (paystackReference) {
      const existing = await prisma.donation.findFirst({
        where: { paystack_reference: paystackReference },
        select: { id: true },
      });

      if (existing) {
        const existingDonation = await prisma.donation.findUnique({
          where: { id: existing.id },
        });
        if (existingDonation) return mapPrismaToDonation(existingDonation);
      }
    }

    data = await prisma.$transaction(async (tx) => {
      const donation = await tx.donation.create({
        data: {
          causeId: causeId,
          ...(userId ? { userId: userId } : {}),
          ...(paystackReference
            ? { paystack_reference: paystackReference }
            : {}),
          payment_provider: paymentProvider,
          amount: donationAmount,
          tip_amount: finalTipAmount,
          name: effectiveAnonymous ? "Anonymous" : effectiveName,
          email: donationData.email,
          message: donationData.message || null,
          is_anonymous: effectiveAnonymous,
          status: "completed",
        },
      });

      await tx.cause.update({
        where: { id: causeId },
        data: { raised: { increment: donationAmount } },
      });

      return donation;
    });
    try {
      await syncMilestoneRequirements(causeId);
    } catch (e) {
      console.error("Error syncing proof milestones:", e);
    }
  } catch (error) {
    const prismaCode = (error as { code?: string } | null)?.code;
    if (prismaCode === "P2002" && paystackReference) {
      const existing = await prisma.donation.findFirst({
        where: { paystack_reference: paystackReference },
      });
      if (existing) {
        return mapPrismaToDonation(existing);
      }
    }
    console.error("Error creating donation:", error);
    throw error;
  }

  if (referrerCode) {
    try {
      const { recordDonorReferralAttribution } =
        await import("@/actions/users/referral-attribution");
      await recordDonorReferralAttribution({
        donationId: data.id,
        causeId,
        referralCode: referrerCode,
        donorEmail: donationData.email,
        donorUserId: userId,
      });
    } catch (refErr) {
      console.warn("Failed to record donor referral attribution:", refErr);
    }
  }

  if (userId) {
    try {
      await recordEvent({
        type: "donation",
        userId,
        amount: donationAmount,
        metadata: {
          cause_id: causeId,
          donation_id: data.id,
          is_anonymous: effectiveAnonymous,
        },
      });
    } catch (eventError) {
      console.error("Error recording donation event:", eventError);
    }
  }

  try {
    const { eventBus } = await import("@/lib/event-bus");
    eventBus.emit("donation", {
      type: "donation",
      data: mapPrismaToDonation(data),
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    console.error("Error emitting fiat donation SSE:", e);
  }

  if (donationData.email) {
    try {
      await prisma.pledges.updateMany({
        where: {
          cause_id: causeId,
          email: donationData.email,
          status: "pending",
        },
        data: { status: "fulfilled" },
      });
    } catch (pledgeError) {
      console.error("Error fulfilling pledge:", pledgeError);
    }
  }

  try {
    const cause = await prisma.cause.findUnique({
      where: { id: causeId },
      select: { title: true, raised: true, goal: true },
    });

    if (cause) {
      const raisedAfter = Number(cause.raised);
      const raisedBefore = raisedAfter - donationAmount;
      const goal = Number(cause.goal);

      if (goal > 0) {
        const percentBefore = (raisedBefore / goal) * 100;
        const percentAfter = (raisedAfter / goal) * 100;

        let milestoneReached: 50 | 100 | null = null;
        if (percentBefore < 50 && percentAfter >= 50 && percentAfter < 100) {
          milestoneReached = 50;
        } else if (percentBefore < 100 && percentAfter >= 100) {
          milestoneReached = 100;
        }

        if (milestoneReached) {
          const followers = await prisma.campaign_follows.findMany({
            where: { cause_id: causeId },
            select: { email: true },
          });

          if (followers && followers.length > 0) {
            const followerEmails = followers.map((f: any) => f.email);
            const appUrl =
              process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com";

            fetch(`${appUrl}/api/mail/follower-update`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...internalApiHeaders(),
              },
              body: JSON.stringify({
                type: "milestone",
                data: {
                  followers: followerEmails,
                  causeTitle: cause.title,
                  causeUrl: `${appUrl}/campaigns/${causeId}`,
                  milestone: milestoneReached,
                },
              }),
            }).catch((err) =>
              console.error("Error calling follower-update API:", err),
            );
          }
        }
      }
    }
  } catch (milestoneError) {
    console.error("Error in milestone detection:", milestoneError);
  }

  await sendCauseDonationEmails(
    {
      causeId,
      amount: donationAmount,
      donorName: effectiveName,
      donorEmail: donationData.email,
      donorMessage: donationData.message,
      reference: paystackReference,
      isAnonymous: effectiveAnonymous,
    },
    false,
  );

  revalidatePath(`/campaigns/${causeId}`);
  revalidatePath("/causes");
  revalidatePath("/");
  if (userId) {
    revalidatePath("/dashboard/donations");
  }

  return mapPrismaToDonation(data);
}

export async function listDonationsForCause(
  causeId: string,
): Promise<Donation[]> {
  try {
    const [data, crypto] = await Promise.all([
      prisma.donation.findMany({
        where: { causeId: causeId },
        include: {
          user: {
            select: {
              displayName: true,
              fullName: true,
              username: true,
              donationPreference: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      listCryptoDonationsForCause(causeId),
    ]);

    const fiat = data.map((row) => {
      const anonymous =
        Boolean(row.is_anonymous) ||
        row.user?.donationPreference === "anonymous";
      const resolvedName = anonymous
        ? "Anonymous"
        : row.user
          ? resolvePublicDisplayName(row.user, row.name || "Supporter")
          : row.name;

      return mapPrismaToDonation({
        ...row,
        name: resolvedName,
        is_anonymous: anonymous,
      });
    });

    return [...fiat, ...crypto].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    );
  } catch (error) {
    console.error("Error listing donations:", error);
    throw error;
  }
}

export async function listUserDonations(
  userId: string,
  timeframe: "all" | "recent" = "all",
): Promise<DonationWithCause[]> {
  try {
    let whereClause: any = { userId: userId };
    let since: Date | undefined;

    if (timeframe === "recent") {
      since = new Date();
      since.setDate(since.getDate() - 30);
      whereClause.createdAt = { gte: since };
    }

    const [data, crypto] = await Promise.all([
      prisma.donation.findMany({
        where: whereClause,
        include: {
          cause: {
            select: { title: true, category: true, status: true, slug: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      listCryptoDonationsForUser(userId, since),
    ]);

    const cryptoRows = crypto.map((row) => mapCryptoWithCause(userId, row));

    return [...data.map(mapDonationWithCause), ...cryptoRows].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    );
  } catch (error) {
    console.error("Error listing user donations:", error);
    throw error;
  }
}

type CryptoGiftRow = Awaited<
  ReturnType<typeof listCryptoDonationsForUser>
>[number];

function mapCryptoWithCause(
  userId: string,
  row: CryptoGiftRow,
): DonationWithCause {
  const anonymous = row.user?.donationPreference === "anonymous";
  return {
    id: row.id,
    cause_id: row.cause_id,
    user_id: userId,
    amount: Number(row.amount_in_naira),
    name: anonymous ? "Anonymous" : resolvePublicDisplayName(row.user),
    email: "",
    message: null,
    is_anonymous: anonymous,
    status: "completed",
    receipt_url: null,
    created_at: (row.created_at ?? new Date(0)).toISOString(),
    cause: {
      title: row.cause.title,
      category: row.cause.category,
      status: row.cause.status ?? null,
      slug: row.cause.slug,
    },
  };
}

function mapDonationWithCause(item: any): DonationWithCause {
  return {
    ...mapPrismaToDonation(item),
    cause: {
      title: item.cause?.title || "Unknown Cause",
      category: item.cause?.category || "Unknown",
      status: item.cause?.status ?? null,
      slug: item.cause?.slug || null,
    },
  };
}

export interface UserDonationsPage {
  donations: DonationWithCause[];
  total: number;
  totalAmount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listUserDonationsPage(
  userId: string,
  {
    timeframe = "all",
    page = 1,
    pageSize = 10,
  }: {
    timeframe?: "all" | "recent";
    page?: number;
    pageSize?: number;
  } = {},
): Promise<UserDonationsPage> {
  const safePageSize = Math.min(Math.max(Math.floor(pageSize) || 10, 1), 50);
  const safePage = Math.max(Math.floor(page) || 1, 1);

  const where: any = { userId };
  let since: Date | undefined;
  if (timeframe === "recent") {
    since = new Date();
    since.setDate(since.getDate() - 30);
    where.createdAt = { gte: since };
  }
  const skip = (safePage - 1) * safePageSize;

  try {
    // Fiat and crypto live in separate tables: take the newest skip+size from
    // each, merge, then slice. Totals come from one aggregate per table.
    const [rows, cryptoRows, summary, cryptoSummary] = await Promise.all([
      prisma.donation.findMany({
        where,
        include: {
          cause: {
            select: { title: true, category: true, status: true, slug: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: skip + safePageSize,
      }),
      listCryptoDonationsForUser(userId, since, skip + safePageSize),
      prisma.donation.aggregate({
        where,
        _sum: { amount: true },
        _count: { _all: true },
      }),
      cryptoGivingSummary(userId, since),
    ]);

    const total = summary._count._all + cryptoSummary.count;
    const donations = [
      ...rows.map(mapDonationWithCause),
      ...cryptoRows.map((row) => mapCryptoWithCause(userId, row)),
    ]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(skip, skip + safePageSize);

    return {
      donations,
      total,
      totalAmount: Number(summary._sum.amount || 0) + cryptoSummary.amount,
      page: safePage,
      pageSize: safePageSize,
      totalPages: Math.max(Math.ceil(total / safePageSize), 1),
    };
  } catch (error) {
    console.error("Error listing user donations page:", error);
    throw error;
  }
}
