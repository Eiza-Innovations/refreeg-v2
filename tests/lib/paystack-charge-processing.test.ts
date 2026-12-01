/**
 * tests/lib/paystack-charge-processing.test.ts
 *
 * Unit tests for Paystack charge processing with referral attribution.
 * Verifies that ref_v1 from metadata is extracted and passed to createDonation.
 */

const mockCreateDonation = jest.fn();
const mockVerifyTransactionFull = jest.fn();

jest.mock("@/actions/donations/donation-actions", () => ({
  createDonation: (...args: any[]) => mockCreateDonation(...args),
}));

jest.mock("@/actions/wishlists/wishlist-actions", () => ({
  findWishlistPaymentIntent: jest.fn().mockResolvedValue(null),
  recordWishlistContribution: jest.fn(),
}));

jest.mock("@/services/payment-provider", () => ({
  verifyTransactionFull: (...args: any[]) => mockVerifyTransactionFull(...args),
}));

jest.mock("@/lib/payments/pledge-provider", () => ({
  processPledgeAuthorizationSuccess: jest.fn(),
  processPledgeScheduledChargeSuccess: jest.fn(),
}));

import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import {
  calculateLegacyProviderFee,
  calculateProviderFee,
  calculateServiceFee,
} from "@/lib/utils";

function expectedKoboFor(donationNaira: number, tipNaira = 0): number {
  return Math.round(
    (donationNaira +
      calculateServiceFee(donationNaira) +
      calculateProviderFee(donationNaira, "paystack", tipNaira) +
      tipNaira) *
      100,
  );
}

describe("Paystack Charge Processing - Referral Attribution", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    [1012000, "independent-v1", true],
    [1010000, undefined, true],
    [1010000, "independent-v1", false],
  ])(
    "verifies a large gift total %s under policy %s",
    async (total, feePolicy, expected) => {
      const original = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
      try {
        mockVerifyTransactionFull.mockResolvedValue({
          status: "success",
          amount: Number(total) * 100,
          metadata: {
            cause_id: "cause-paystack-123",
            amount: 1_000_000,
            fee_policy: feePolicy,
          },
        });
        const result = await processSuccessfulCharge("large_gift_ref");
        expect(result.ok).toBe(expected);
        expect(mockCreateDonation).toHaveBeenCalledTimes(expected ? 1 : 0);
      } finally {
        if (original === undefined)
          delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
        else process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = original;
      }
    },
  );

  it("extracts ref_v1 from Paystack metadata and passes to createDonation", async () => {
    mockVerifyTransactionFull.mockResolvedValue({
      status: "success",
      amount: expectedKoboFor(5000),
      metadata: {
        cause_id: "cause-paystack-123",
        user_id: "user-donor-456",
        amount: 5000,
        customer_name: "Paystack Donor",
        email: "donor@paystack.com",
        is_anonymous: false,
        ref_v1: "PAYSTACK_REF_CODE",
      },
    });

    const result = await processSuccessfulCharge("paystack_ref_001");

    expect(result.ok).toBe(true);
    expect(mockCreateDonation).toHaveBeenCalledWith(
      "cause-paystack-123",
      "user-donor-456",
      expect.objectContaining({
        amount: 5000,
        email: "donor@paystack.com",
      }),
      undefined,
      "paystack_ref_001",
      "paystack",
      "PAYSTACK_REF_CODE",
    );
  });

  it("handles missing ref_v1 gracefully in Paystack metadata", async () => {
    mockVerifyTransactionFull.mockResolvedValue({
      status: "success",
      amount: expectedKoboFor(5000),
      metadata: {
        cause_id: "cause-paystack-123",
        amount: 5000,
        email: "donor@paystack.com",
      },
    });

    const result = await processSuccessfulCharge("paystack_ref_002");

    expect(result.ok).toBe(true);
    expect(mockCreateDonation).toHaveBeenCalledWith(
      "cause-paystack-123",
      null,
      expect.objectContaining({
        amount: 5000,
      }),
      undefined,
      "paystack_ref_002",
      "paystack",
      undefined,
    );
  });

  it("returns { ok: false } if Paystack transaction verification fails", async () => {
    mockVerifyTransactionFull.mockResolvedValue({
      status: "failed",
    });

    const result = await processSuccessfulCharge("failed_ref");

    expect(result.ok).toBe(false);
    expect(mockCreateDonation).not.toHaveBeenCalled();
  });

  it("refuses to record a donation when the charged amount differs from metadata", async () => {
    mockVerifyTransactionFull.mockResolvedValue({
      status: "success",
      amount: expectedKoboFor(5000) + 500_00,
      metadata: {
        cause_id: "cause-paystack-123",
        amount: 5000,
        email: "donor@paystack.com",
      },
    });

    const result = await processSuccessfulCharge("paystack_ref_003");

    expect(result.ok).toBe(false);
    expect(mockCreateDonation).not.toHaveBeenCalled();
  });

  it("still accepts legacy non-grossed-up totals for in-flight rollout transactions", async () => {
    const legacyKobo = Math.round(
      (5000 +
        calculateServiceFee(5000) +
        calculateLegacyProviderFee(5000, "paystack")) *
        100,
    );
    mockVerifyTransactionFull.mockResolvedValue({
      status: "success",
      amount: legacyKobo,
      metadata: {
        cause_id: "cause-paystack-123",
        amount: 5000,
        email: "donor@paystack.com",
      },
    });

    const result = await processSuccessfulCharge("paystack_legacy_ref");

    expect(result.ok).toBe(true);
    expect(mockCreateDonation).toHaveBeenCalledTimes(1);
  });

  it("rejects negative tip_amount or non-positive donation amount even if charged total matches", async () => {
    mockVerifyTransactionFull.mockResolvedValueOnce({
      status: "success",
      amount: 9_634_600,
      metadata: {
        cause_id: "cause-paystack-123",
        amount: 100_000,
        tip_amount: -3_654,
        email: "attacker@example.com",
      },
    });

    const negTipResult = await processSuccessfulCharge("paystack_neg_tip");
    expect(negTipResult).toEqual({ ok: false, reason: "amount_mismatch" });
    expect(mockCreateDonation).not.toHaveBeenCalled();
  });
});
