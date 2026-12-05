import type { Donation as DonationRecord, Prisma } from "@prisma/client";

export type DonationRow = Pick<
  DonationRecord,
  "amount" | "tip_amount" | "createdAt"
>;

export type DonationWithCauseRow = DonationRow & {
  cause: Prisma.CauseGetPayload<{
    select: { title: true; category: true; status: true; slug: true };
  }> | null;
};

export type CreatedDonation = {
  donation: DonationRecord;
  causeId: string;
  userId: string | null;
  amount: number;
  donorName: string;
  donorEmail: string;
  donorMessage?: string;
  isAnonymous: boolean;
  reference?: string | null;
  referrerCode?: string | null;
};
