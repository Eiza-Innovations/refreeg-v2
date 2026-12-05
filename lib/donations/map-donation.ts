import type { Donation, DonationWithCause } from "@/types/donation-types";
import type {
  DonationRow,
  DonationWithCauseRow,
} from "@/types/donation-record-types";

/** Keeps the stored columns, which live-update listeners also read. */
export function mapDonation(row: DonationRow) {
  return {
    ...row,
    amount: Number(row.amount),
    tip_amount: row.tip_amount ? Number(row.tip_amount) : 0,
    created_at: row.createdAt?.toISOString() ?? "",
  } as unknown as Donation;
}

export function mapDonationWithCause(
  row: DonationWithCauseRow,
): DonationWithCause {
  return {
    ...mapDonation(row),
    // Profile pages are public, so the donor's address stays on the server.
    email: "",
    cause: {
      title: row.cause?.title || "Unknown Cause",
      category: row.cause?.category || "Unknown",
      status: row.cause?.status ?? null,
      slug: row.cause?.slug || null,
    },
  };
}
