/** @jest-environment node */
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { verifyTransactionFull } from "@/services/payment-provider";
import { creditWalletForDonation } from "@/lib/money-wallet/credit-donation";
import { createDonation } from "@/lib/donations/create-donation";
import {
  calculatePaymentBreakdown,
  calculateServiceFee,
} from "@/lib/payments/fee-breakdown";

jest.mock("@/services/payment-provider", () => ({
  verifyTransactionFull: jest.fn(),
}));
jest.mock("@/lib/money-wallet/credit-donation", () => ({
  creditWalletForDonation: jest.fn(),
}));
jest.mock("@/lib/donations/create-donation", () => ({
  createDonation: jest.fn(),
}));
jest.mock("@/lib/causes/live-announcements", () => ({
  revalidateLiveAnnouncements: jest.fn(),
}));
jest.mock("@/services/mail", () => ({
  sendPledgeConfirmationEmail: jest.fn(),
}));
jest.mock("@/lib/wishlist/contributions", () => ({
  findWishlistPaymentIntent: jest.fn().mockResolvedValue(null),
  recordWishlistContribution: jest.fn(),
}));
jest.mock("@/actions/wishlists/wishlist-actions", () => ({
  getWishlistGiftByReference: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    pledges: {
      findUnique: jest.fn().mockResolvedValue({
        id: "p1",
        cause_id: "c1",
        amount: 5000,
        status: "pending",
        user_id: null,
        paystack_payment_status: "authorized",
      }),
      update: jest.fn(),
    },
  },
}));

const verify = verifyTransactionFull as jest.Mock;
const credit = creditWalletForDonation as jest.Mock;
const charge = (kobo: number, metadata: object, extra: object = {}) =>
  verify.mockResolvedValue({
    status: "success",
    currency: "NGN",
    amount: kobo,
    metadata,
    ...extra,
  });

const pledgeMeta = {
  pledge_flow: "scheduled_charge",
  pledge_id: "p1",
  cause_id: "c1",
  amount: 5000,
  settlement: "wallet",
  email: "a@b.co",
};
const pledgeKobo = (5000 + calculateServiceFee(5000)) * 100;

beforeEach(() => jest.clearAllMocks());

describe("forged charge metadata cannot create wallet money", () => {
  it("rejects a scheduled pledge charge that paid less than it claims", async () => {
    charge(100_00, { ...pledgeMeta, amount: 1_000_000 });
    const result = await processSuccessfulCharge("r1");
    expect(result.ok).toBe(false);
    expect(credit).not.toHaveBeenCalled();
    expect(createDonation).not.toHaveBeenCalled();
  });

  it("credits the pledge's own amount and campaign, not the metadata's", async () => {
    charge(pledgeKobo, { ...pledgeMeta, cause_id: "someone-else", amount: 9 });
    await processSuccessfulCharge("r2");
    expect(credit).toHaveBeenCalledWith("r2", "c1", 5000);
  });

  it("never credits a scheduled charge that was split to a subaccount", async () => {
    charge(pledgeKobo, pledgeMeta, {
      subaccount: { subaccount_code: "ACCT_x" },
    });
    await processSuccessfulCharge("r3");
    expect(credit).not.toHaveBeenCalled();
  });

  it("never credits a donation that was split to a subaccount", async () => {
    const total = calculatePaymentBreakdown({
      amount: 5000,
      provider: "paystack",
      tipAmount: 0,
    }).totalCharge;
    charge(
      Math.round(total * 100),
      { cause_id: "c1", amount: 5000, settlement: "wallet" },
      {
        subaccount: { subaccount_code: "ACCT_x" },
      },
    );
    await processSuccessfulCharge("r4");
    expect(createDonation).toHaveBeenCalled();
    expect(credit).not.toHaveBeenCalled();
  });
});
