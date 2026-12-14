/**
 * Bot checkouts send the API campaign id as cause_id; the webhook must record
 * them as bot donations, once, however many times it is asked.
 */
const CAMPAIGN_ID = "22222222-2222-4222-8222-222222222222";
const mockVerify = jest.fn();
const rows: any[] = [];

jest.mock("@/lib/prisma", () => {
  const prisma: any = {
    paystack_payment_intents: { findUnique: jest.fn() },
    api_campaigns: {
      findUnique: jest.fn(async () => ({
        id: "22222222-2222-4222-8222-222222222222",
        developer_id: "dev-1",
      })),
      update: jest.fn(),
    },
    api_donations: {
      findUnique: jest.fn(async () => rows[0] ?? null),
      create: jest.fn(async ({ data }) => {
        if (rows.length) throw { code: "P2002" };
        rows.push({ id: "bot-donation-1", ...data });
        return rows[0];
      }),
    },
  };
  prisma.$transaction = jest.fn((run) => run(prisma));
  return { prisma };
});
jest.mock("@/lib/donations/create-donation", () => ({
  createDonation: jest.fn(),
}));
jest.mock("@/lib/causes/live-announcements", () => ({
  revalidateLiveAnnouncements: jest.fn(),
}));
jest.mock("@/actions/wishlists/wishlist-actions", () => ({
  findWishlistPaymentIntent: jest.fn().mockResolvedValue(null),
}));
jest.mock("@/services/payment-provider", () => ({
  verifyTransactionFull: (...args: unknown[]) => mockVerify(...args),
}));
jest.mock("@/lib/payments/pledge-provider", () => ({}));
jest.mock("@/utils/api-bot/webhook-utils", () => ({
  dispatchWebhook: jest.fn().mockResolvedValue(undefined),
}));

import { createDonation } from "@/lib/donations/create-donation";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { prisma } from "@/lib/prisma";
import { dispatchWebhook } from "@/utils/api-bot/webhook-utils";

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
  amount,
  metadata: {
    fee_policy: "independent-v1",
    cause_id: CAMPAIGN_ID,
    user_id: "dev-1",
    amount: 5000,
    tip_amount: 200,
    customer_name: "Ada",
    email: "ada@example.com",
    is_anonymous: false,
  },
});

describe("Paystack bot donations", () => {
  beforeEach(() => {
    rows.length = 0;
  });

  it("records a bot charge once and notifies the developer once", async () => {
    mockVerify.mockResolvedValue(charge(paidKobo));

    await processSuccessfulCharge("bot-ref");
    const second = await processSuccessfulCharge("bot-ref");

    expect(second).toEqual({ ok: true, reason: "bot_donation_created" });
    expect(createDonation).not.toHaveBeenCalled();
    expect(rows).toHaveLength(1);
    expect(prisma.api_campaigns.update).toHaveBeenCalledTimes(1);
    expect(prisma.api_campaigns.update).toHaveBeenCalledWith({
      where: { id: CAMPAIGN_ID },
      data: { raised_amount: { increment: 5000 } },
    });
    expect(dispatchWebhook).toHaveBeenCalledTimes(1);
    expect(rows[0]).toMatchObject({
      api_campaign_id: CAMPAIGN_ID,
      amount: 5000,
      tip_amount: 200,
      donor_name: "Ada",
      paystack_reference: "bot-ref",
      mode: "live",
    });
  });

  it("records a bot charge that lost its metadata", async () => {
    mockVerify.mockResolvedValue({ ...charge(paidKobo), metadata: {} });
    (prisma.paystack_payment_intents.findUnique as jest.Mock).mockResolvedValue(
      {
        api_campaign_id: CAMPAIGN_ID,
        amount: 5000,
        tip_amount: 200,
        is_international: false,
        donor_email: "ada@example.com",
        is_anonymous: false,
      },
    );

    await processSuccessfulCharge("bot-bare");

    expect(rows[0]).toMatchObject({ api_campaign_id: CAMPAIGN_ID });
  });

  it("rejects a bot charge that does not match its amount", async () => {
    mockVerify.mockResolvedValue(charge(paidKobo - 100));

    await expect(processSuccessfulCharge("bot-short")).resolves.toEqual({
      ok: false,
      reason: "amount_mismatch",
    });
    expect(rows).toHaveLength(0);
  });
});
