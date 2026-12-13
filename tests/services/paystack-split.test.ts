jest.mock("@/lib/payments/payment-intents", () => ({
  clearDonorDetails: jest.fn(),
  savePaymentIntent: jest.fn(),
  restorePaymentMetadata: jest.fn(async (_reference, metadata) => metadata),
}));

import Paystack from "@/services/paystack";
import {
  calculateProviderFee,
  calculateServiceFee,
} from "@/lib/payments/fee-breakdown";

describe("Paystack.initializeTransaction split calculation", () => {
  const originalFee = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
  const originalPost = Paystack.api.post;

  afterEach(() => {
    Paystack.api.post = originalPost;
    if (originalFee === undefined) {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    } else {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = originalFee;
    }
  });

  it("routes gateway fee to subaccount (bearer: subaccount) while RefreeG clears platformNetShare", async () => {
    process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
    const mockPost = jest.fn().mockResolvedValueOnce({
      data: {
        data: {
          authorization_url: "https://checkout.paystack.com/abc",
          reference: "ref_123",
          access_code: "acc_123",
        },
      },
    });
    Paystack.api.post = mockPost;

    const amount = 100_000;
    const serviceFee = calculateServiceFee(amount);
    const providerFee = calculateProviderFee(amount, "paystack", 0);

    await Paystack.initializeTransaction({
      amount,
      email: "donor@example.com",
      causeId: "cause-1",
      full_name: "Ada Lovelace",
      serviceFee,
      providerFee,
      tipAmount: 0,
      isAnonymous: false,
      subaccounts: [{ subaccount: "ACCT_123", share: amount * 100 }],
    });

    expect(mockPost).toHaveBeenCalledWith(
      "/transaction/initialize",
      expect.objectContaining({
        amount: 10_365_500,
        transaction_charge: 200_000,
        subaccount: "ACCT_123",
        bearer: "subaccount",
      }),
    );

    const payload = mockPost.mock.calls[0][1] as {
      amount: number;
      transaction_charge: number;
    };

    const paystackActualFeeKobo = Math.round(payload.amount * 0.015 + 10_000);
    expect(payload.transaction_charge).toBe(200_000);
    expect(
      payload.amount - payload.transaction_charge - paystackActualFeeKobo,
    ).toBeGreaterThanOrEqual(10_000_000);
  });

  it("prices international donations at 3.9% + ₦100, enables apple_pay, and splits platformNetShare to main account", async () => {
    process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
    const mockPost = jest.fn().mockResolvedValueOnce({
      data: {
        data: {
          authorization_url: "https://checkout.paystack.com/intl",
          reference: "ref_intl",
          access_code: "acc_intl",
        },
      },
    });
    Paystack.api.post = mockPost;

    const amount = 10_000;
    const serviceFee = calculateServiceFee(amount);
    const providerFee = calculateProviderFee(amount, "paystack", 0, true);

    await Paystack.initializeTransaction({
      amount,
      email: "intl@example.com",
      causeId: "cause-1",
      full_name: "International Donor",
      serviceFee,
      providerFee,
      tipAmount: 0,
      isInternational: true,
      isAnonymous: false,
      subaccounts: [{ subaccount: "ACCT_123", share: amount * 100 }],
    });

    expect(mockPost).toHaveBeenCalledWith(
      "/transaction/initialize",
      expect.objectContaining({
        amount: 1_071_900,
        transaction_charge: 20_000,
        bearer: "subaccount",
        channels: ["card", "apple_pay"],
        metadata: expect.objectContaining({
          fee_policy: "independent-v1",
          is_international: true,
        }),
      }),
    );

    const payload = mockPost.mock.calls[0][1] as {
      amount: number;
      transaction_charge: number;
    };
    expect(payload.amount - payload.transaction_charge).toBe(1_051_900);
  });

  it("keeps the quoted wishlist payout after Paystack fees and commission", async () => {
    process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
    const mockPost = jest.fn().mockResolvedValue({ data: { data: {} } });
    Paystack.api.post = mockPost;

    await Paystack.initializeTransaction({
      amount: 10_000,
      commission: 476.19,
      serviceFee: 200,
      providerFee: 257,
      email: "donor@example.com",
      full_name: "Ada Lovelace",
      isAnonymous: false,
      wishlistItemId: "item-1",
      subaccounts: [{ subaccount: "ACCT_123", share: 1_000_000 }],
    });

    expect(mockPost).toHaveBeenCalledWith(
      "/transaction/initialize",
      expect.objectContaining({
        amount: 1_045_700,
        transaction_charge: 93_319,
        bearer: "account",
      }),
    );
  });
});
