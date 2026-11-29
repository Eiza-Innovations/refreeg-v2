import Paystack from "@/services/paystack";
import { calculateProviderFee, calculateServiceFee } from "@/lib/utils";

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

  it("includes providerFee in transaction_charge so subaccount receives exact donation and RefreeG keeps full service fee", async () => {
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
    const serviceFee = calculateServiceFee(amount); // 2,000
    const providerFee = calculateProviderFee(amount, "paystack", 0); // 1,655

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
        amount: 10_365_500, // ₦103,655 in kobo
        transaction_charge: 365_500, // ₦3,655 = serviceFee + providerFee + tip
        subaccount: "ACCT_123",
        bearer: "account",
      }),
    );

    const payload = mockPost.mock.calls[0][1] as {
      amount: number;
      transaction_charge: number;
    };
    // Subaccount receives exact donation (₦100,000)
    expect(payload.amount - payload.transaction_charge).toBe(10_000_000);
    // RefreeG clears at least the full ₦2,000 service fee after Paystack deducts 1.5% + ₦100
    const paystackActualFeeKobo = Math.round(payload.amount * 0.015 + 10_000);
    expect(
      payload.transaction_charge - paystackActualFeeKobo,
    ).toBeGreaterThanOrEqual(200_000);
  });
});
