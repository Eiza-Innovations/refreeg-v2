/** @jest-environment node */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/mobile/payments/charge/route";
import { prisma } from "@/lib/prisma";
import Paystack from "@/services/paystack";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";

jest.mock("@/lib/api/rate-limit", () => ({
  enforceRateLimit: jest.fn(() => null),
}));

jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));

jest.mock("@/lib/auth/store-review-demo", () => ({
  isStoreReviewDemoAccount: jest.fn(() => false),
  decodeStoreReviewDemoReference: jest.fn(),
  encodeStoreReviewDemoReference: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("@/services/paystack", () => ({
  __esModule: true,
  default: {
    charge: jest.fn(),
    submitPin: jest.fn(),
    submitOtp: jest.fn(),
    submitPhone: jest.fn(),
  },
}));

const CAUSE_ID = "11111111-1111-4111-8111-111111111111";
const originalServiceFee = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

function buildChargeRequest(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest("http://localhost:3000/api/mobile/payments/charge", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/mobile/payments/charge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
    (Paystack.charge as jest.Mock).mockResolvedValue({
      status: "send_otp",
      reference: "ref_charge_123",
      display_text: "Complete transfer",
      account_number: "0123456789",
      bank: { name: "Test Bank" },
    });
  });

  afterAll(() => {
    if (originalServiceFee === undefined) {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    } else {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = originalServiceFee;
    }
  });

  it("splits local bank_transfer donations to cause subaccount and clamps isInternational", async () => {
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      status: "approved",
      paused: false,
      compliance_paused: false,
      user: { subAccountCode: "ACCT_cause_1" },
    });

    const response = await POST(
      buildChargeRequest({
        causeId: CAUSE_ID,
        amount: 10000,
        email: "Donor@Example.com",
        channel: "bank_transfer",
        isInternational: true,
      }),
    );

    expect(response.status).toBe(200);
    expect(Paystack.charge).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "donor@example.com",
        amount: 1045700,
        subaccount: "ACCT_cause_1",
        bearer: "subaccount",
        transaction_charge: 20000,
        bank_transfer: {},
        metadata: expect.objectContaining({
          fee_policy: "independent-v1",
          is_international: false,
          amount: 10000,
          tip_amount: 0,
        }),
      }),
    );
  });

  it("splits international card donations with tip and keeps is_international true", async () => {
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      status: "approved",
      paused: false,
      compliance_paused: false,
      user: { subAccountCode: "ACCT_cause_1" },
    });

    const expected = calculatePaymentBreakdown({
      amount: 10000,
      provider: "paystack",
      tipAmount: 500,
      isInternational: true,
    });

    const response = await POST(
      buildChargeRequest({
        causeId: CAUSE_ID,
        amount: 10000,
        tipAmount: 500,
        email: "intl@example.com",
        channel: "card",
        isInternational: true,
        card: {
          number: "4111 1111 1111 1111",
          cvv: "123",
          expiry_month: "12",
          expiry_year: "28",
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(Paystack.charge).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "intl@example.com",
        amount: Math.round(expected.totalCharge * 100),
        subaccount: "ACCT_cause_1",
        bearer: "subaccount",
        transaction_charge: Math.round(expected.platformNetShare * 100),
        metadata: expect.objectContaining({
          fee_policy: "independent-v1",
          is_international: true,
          amount: 10000,
          tip_amount: 500,
        }),
      }),
    );
  });

  it("does not split N50 card_setup verification charges", async () => {
    (authenticateMobileRequest as jest.Mock).mockResolvedValue({
      user: { id: "user-1", email: "user@example.com", fullName: "Test User" },
    });

    const response = await POST(
      buildChargeRequest(
        {
          causeId: "card_setup",
          amount: 50,
          email: "user@example.com",
          channel: "card",
          card: {
            number: "4111111111111111",
            cvv: "123",
            expiry_month: "12",
            expiry_year: "28",
          },
        },
        { authorization: "Bearer test-token" },
      ),
    );

    expect(response.status).toBe(200);
    const payload = (Paystack.charge as jest.Mock).mock.calls[0][0];
    expect(payload.amount).toBe(5000);
    expect(payload.subaccount).toBeUndefined();
    expect(payload.bearer).toBeUndefined();
    expect(payload.transaction_charge).toBeUndefined();
    expect(payload.metadata).toEqual(
      expect.objectContaining({ purpose: "card_setup" }),
    );
  });

  it("omits subaccount split parameters when cause owner has no subAccountCode", async () => {
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      status: "approved",
      paused: false,
      compliance_paused: false,
      user: { subAccountCode: null },
    });

    const response = await POST(
      buildChargeRequest({
        causeId: CAUSE_ID,
        amount: 5000,
        email: "donor@example.com",
        channel: "bank_transfer",
      }),
    );

    expect(response.status).toBe(200);
    const payload = (Paystack.charge as jest.Mock).mock.calls[0][0];
    expect(payload.amount).toBe(528000);
    expect(payload.subaccount).toBeUndefined();
    expect(payload.bearer).toBeUndefined();
    expect(payload.transaction_charge).toBeUndefined();
  });

  it("rejects unauthenticated card_setup requests with 401", async () => {
    const response = await POST(
      buildChargeRequest({
        causeId: "card_setup",
        amount: 50,
        email: "user@example.com",
        channel: "card",
      }),
    );

    expect(response.status).toBe(401);
    expect(Paystack.charge).not.toHaveBeenCalled();
  });

  it("rejects card_setup requests when amount is not 50", async () => {
    (authenticateMobileRequest as jest.Mock).mockResolvedValue({
      user: { id: "user-1", email: "user@example.com", fullName: "Test User" },
    });

    const response = await POST(
      buildChargeRequest(
        {
          causeId: "card_setup",
          amount: 100,
          email: "user@example.com",
          channel: "card",
        },
        { authorization: "Bearer test-token" },
      ),
    );

    expect(response.status).toBe(400);
    expect(Paystack.charge).not.toHaveBeenCalled();
  });
});
