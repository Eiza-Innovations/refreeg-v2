/**
 * Paystack sometimes returns a successful charge without the metadata we sent;
 * the intent saved at initialize must record it, once, and only for the right amount.
 */
const mockVerify = jest.fn();
const rows: any[] = [];

jest.mock("@/lib/prisma", () => {
  const prisma: any = {
    paystack_payment_intents: { findUnique: jest.fn() },
    donation: {
      findFirst: jest.fn(async () => rows[0] ?? null),
      create: jest.fn(async ({ data }) => {
        rows.push({ id: "donation-1", ...data });
        return rows[rows.length - 1];
      }),
    },
    cause: {
      update: jest
        .fn()
        .mockResolvedValue({ id: "cause-1", raised: 5000, goal: 10000 }),
    },
    web_push_events: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    user: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  prisma.$transaction = jest.fn((run) => run(prisma));
  return { prisma };
});
jest.mock("@/lib/causes/proof-milestones", () => ({
  syncMilestoneRequirementsSafely: jest.fn(),
}));
jest.mock("@/lib/donations/donation-effects", () => ({
  runDonationEffects: jest.fn(),
}));
jest.mock("@/lib/donations/map-donation", () => ({
  mapDonation: (row: unknown) => row,
}));
jest.mock("@/lib/causes/live-announcements", () => ({
  revalidateLiveAnnouncements: jest.fn(),
}));
jest.mock("@/actions/wishlists/wishlist-actions", () => ({
  getWishlistGiftByReference: jest.fn().mockResolvedValue(null),
}));
jest.mock("@/lib/wishlist/contributions", () => ({
  findWishlistPaymentIntent: jest.fn().mockResolvedValue(null),
}));
jest.mock("@/services/payment-provider", () => ({
  verifyTransactionFull: (...args: unknown[]) => mockVerify(...args),
}));
jest.mock("@/lib/payments/pledge-provider", () => ({}));

import { prisma } from "@/lib/prisma";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";

const findIntent = prisma.paystack_payment_intents.findUnique as jest.Mock;
const intent = {
  cause_id: "cause-1",
  api_campaign_id: null,
  user_id: null,
  amount: 5000,
  tip_amount: 200,
  is_international: false,
  donor_name: "Ada",
  donor_email: "ada@example.com",
  message: "Keep going",
  is_anonymous: false,
  referrer_code: "REF1",
};
const paidKobo = Math.round(
  calculatePaymentBreakdown({
    amount: 5000,
    provider: "paystack",
    tipAmount: 200,
  }).totalCharge * 100,
);
const charge = (amount: number) => ({
  status: "success",
  currency: "NGN",
  channel: "bank_transfer",
  amount,
  metadata: { referrer: "https://refreeg.com/" },
});

describe("Paystack intent fallback", () => {
  beforeEach(() => {
    rows.length = 0;
    findIntent.mockResolvedValue(intent);
  });

  it("records a charge without metadata once across redeliveries", async () => {
    mockVerify.mockResolvedValue(charge(paidKobo));

    await processSuccessfulCharge("ref-1");
    const second = await processSuccessfulCharge("ref-1");

    expect(second).toEqual({ ok: true, reason: "donation_created" });
    expect(prisma.donation.create).toHaveBeenCalledTimes(1);
    expect(prisma.cause.update).toHaveBeenCalledTimes(1);
    expect(rows[0]).toMatchObject({
      causeId: "cause-1",
      amount: 5000,
      tip_amount: 200,
      name: "Ada",
      email: "ada@example.com",
      paystack_reference: "ref-1",
    });
  });

  it("rejects a charge that does not match the saved amount", async () => {
    mockVerify.mockResolvedValue(charge(paidKobo - 100));

    await expect(processSuccessfulCharge("ref-2")).resolves.toEqual({
      ok: false,
      reason: "amount_mismatch",
    });
    expect(prisma.donation.create).not.toHaveBeenCalled();
  });

  it.each([
    ["there is no intent", null],
    [
      "the intent is for a bot campaign",
      { ...intent, cause_id: null, api_campaign_id: "api-1" },
    ],
  ])("returns missing_cause_id when %s", async (_case, saved) => {
    mockVerify.mockResolvedValue(charge(paidKobo));
    findIntent.mockResolvedValue(saved);

    await expect(processSuccessfulCharge("ref-3")).resolves.toEqual({
      ok: false,
      reason: "missing_cause_id",
    });
    expect(prisma.donation.create).not.toHaveBeenCalled();
  });
});
