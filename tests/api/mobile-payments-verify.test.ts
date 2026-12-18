/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { POST } from "@/app/api/mobile/payments/verify/route";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { prisma } from "@/lib/prisma";
import Paystack from "@/services/paystack";

jest.mock("@/lib/api/rate-limit", () => ({
  enforceRateLimit: jest.fn(() => null),
}));

jest.mock("@/services/paystack", () => ({
  __esModule: true,
  default: { verifyTransactionFull: jest.fn() },
}));

jest.mock("@/lib/payments/paystack-charge-processing", () => ({
  processSuccessfulCharge: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    donation: { findFirst: jest.fn() },
    wishlist_contributions: { findFirst: jest.fn() },
  },
}));

describe("POST /api/mobile/payments/verify", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (enforceRateLimit as jest.Mock).mockReturnValue(null);
  });

  it("verifies a card_setup transaction without querying donation", async () => {
    (Paystack.verifyTransactionFull as jest.Mock).mockResolvedValue({
      status: "success",
      channel: "card",
      amount: 10000,
    });
    (processSuccessfulCharge as jest.Mock).mockResolvedValue({
      ok: true,
      reason: "card_setup_verified",
    });

    const request = new NextRequest(
      "http://localhost/api/mobile/payments/verify",
      {
        method: "POST",
        body: JSON.stringify({ reference: "ref-card-setup-1" }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toMatchObject({
      verified: true,
      reference: "ref-card-setup-1",
      channel: "card",
      totalCharged: 100,
      donation: null,
    });
    expect(prisma.donation.findFirst).not.toHaveBeenCalled();
  });
});
