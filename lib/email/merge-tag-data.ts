import { prisma } from "@/lib/prisma";
import { formatCurrency } from "@/lib/utils";
import { formatDate } from "@/lib/format-date";
import type { AudienceRecipient } from "@/types/email-audience-types";
import type { MergeTagValues } from "@/types/email-types";

const DONATION_TAGS = ["total_donated", "donation_count", "last_donation_date"];
const NO_DONATION_YET = "not yet";

const firstName = (user: AudienceRecipient) =>
  user.firstName || user.displayName || user.fullName?.split(" ")[0] || "there";

const fullName = (user: AudienceRecipient) =>
  user.fullName ||
  [user.firstName, user.lastName].filter(Boolean).join(" ") ||
  firstName(user);

/** Donation, campaign and petition stats for one batch, one grouped query each. */
async function loadStats(ids: string[], tags: Set<string>) {
  const wantsDonations = DONATION_TAGS.some((tag) => tags.has(tag));
  const [donations, campaigns, signatures] = await Promise.all([
    wantsDonations
      ? prisma.donation.groupBy({
          by: ["userId"],
          where: { userId: { in: ids }, status: "completed" },
          _sum: { amount: true },
          _count: { _all: true },
          _max: { createdAt: true },
        })
      : [],
    tags.has("campaign_raised")
      ? prisma.cause.groupBy({
          by: ["userId"],
          where: { userId: { in: ids }, status: "approved" },
          _sum: { raised: true },
        })
      : [],
    tags.has("petitions_signed")
      ? prisma.signatures.groupBy({
          by: ["user_id"],
          where: { user_id: { in: ids } },
          _count: { _all: true },
        })
      : [],
  ]);
  return {
    donations: new Map(donations.map((row) => [row.userId, row])),
    campaigns: new Map(campaigns.map((row) => [row.userId, row])),
    signatures: new Map(signatures.map((row) => [row.user_id, row])),
  };
}

/** Merge-tag values for each recipient in a batch, keyed by user id. */
export async function loadMergeTagValues(
  recipients: AudienceRecipient[],
  tags: Set<string>,
): Promise<Map<string, MergeTagValues>> {
  const stats = await loadStats(
    recipients.map((user) => user.id),
    tags,
  );
  return new Map(
    recipients.map((user) => {
      const donation = stats.donations.get(user.id);
      const lastDonation = donation?._max.createdAt;
      return [
        user.id,
        {
          first_name: firstName(user),
          full_name: fullName(user),
          email: user.email ?? "",
          total_donated: formatCurrency(Number(donation?._sum.amount ?? 0)),
          donation_count: String(donation?._count._all ?? 0),
          last_donation_date: lastDonation
            ? formatDate(lastDonation)
            : NO_DONATION_YET,
          campaign_raised: formatCurrency(
            Number(stats.campaigns.get(user.id)?._sum.raised ?? 0),
          ),
          petitions_signed: String(
            stats.signatures.get(user.id)?._count._all ?? 0,
          ),
        },
      ];
    }),
  );
}
