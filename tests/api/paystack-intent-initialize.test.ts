/**
 * @jest-environment node
 *
 * Every Paystack campaign initialize path saves its own copy of the checkout.
 */
import { POST as webInitialize } from "@/app/api/payments/initialize/route";
import { POST as mobileInitialize } from "@/app/api/mobile/payments/initialize/route";
import { POST as botInitialize } from "@/app/api/bot/donations/initialize/route";
import { GET as botVerify } from "@/app/api/bot/donations/verify/[reference]/route";
import { prisma } from "@/lib/prisma";
import Paystack from "@/services/paystack";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";

const CAUSE_ID = "11111111-1111-4111-8111-111111111111";

jest.mock("next/server", () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      json: async () => body,
      status: init?.status ?? 200,
      headers: new Map(),
    }),
  },
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    api_campaigns: { findFirst: jest.fn(), update: jest.fn() },
    $transaction: jest.fn((run) =>
      run(jest.requireMock("@/lib/prisma").prisma),
    ),
    api_donations: { findFirst: jest.fn(), create: jest.fn() },
    paystack_payment_intents: { create: jest.fn(), findUnique: jest.fn() },
  },
}));
jest.mock("@/services/paystack", () => ({
  __esModule: true,
  default: {
    initializeTransaction: jest.fn(async () => ({ reference: "ref-1" })),
    verifyTransactionFull: jest.fn(),
  },
}));
jest.mock("@/services/payment-provider", () => ({
  initializeTransaction: jest.fn(async () => ({ reference: "ref-1" })),
}));
jest.mock("@/lib/auth/session-user", () => ({
  getSessionUser: jest.fn().mockResolvedValue({ id: "donor-1" }),
}));
jest.mock("@/lib/auth/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));
jest.mock("@/lib/causes/proof-milestones", () => ({
  assertCauseAcceptingDonations: jest.fn(),
}));
jest.mock("@/lib/api/rate-limit", () => ({
  enforceRateLimit: () => null,
}));
jest.mock("@/lib/api/response", () => ({
  parseJsonObjectBody: async (req: { json: () => unknown }) => ({
    ok: true,
    data: await req.json(),
  }),
  apiSuccess: (data: unknown) => ({ status: 200, data }),
  apiError: (error: string, status: number) => ({ status, error }),
  handleCorsPreflight: jest.fn(),
}));
jest.mock("@/utils/api-bot/api-auth", () => ({
  validateApiKey: async () => ({ userId: "dev-1", mode: "live" }),
  rateLimit: () => null,
  handlePreflight: jest.fn(),
}));
jest.mock("@/utils/api-bot/request-logger", () => ({
  logApiRequest: jest.fn(),
}));
jest.mock("@/utils/api-bot/response-utils", () => ({
  successResponse: (data: unknown) => ({ status: 200, data }),
  errorResponse: (error: string, _code: string, status: number) => ({
    status,
    error,
  }),
  ApiErrorCode: {},
}));
jest.mock("@/utils/api-bot/webhook-utils", () => ({
  dispatchWebhook: jest.fn().mockResolvedValue(undefined),
}));

const save = prisma.paystack_payment_intents.create as jest.Mock;
const request = (body: unknown) =>
  ({ headers: new Headers(), json: async () => body }) as any;
const body = {
  amount: 5000,
  tipAmount: 200,
  email: "ada@example.com",
  causeId: CAUSE_ID,
  full_name: "Ada",
  message: "Keep going",
  referrer_code: "REF1",
};

describe("Paystack payment intent at initialize", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      userId: "owner-1",
      status: "approved",
      user: {},
    });
    (prisma.api_campaigns.findFirst as jest.Mock).mockResolvedValue({
      id: CAUSE_ID,
      developer_id: "dev-1",
      mode: "live",
      status: "active",
      sub_account_code: "ACCT_1",
      raised_amount: 0,
    });
  });

  it.each([
    ["web", webInitialize, "donor-1"],
    ["mobile", mobileInitialize, undefined],
  ])("is saved by the %s route", async (_name, initialize, userId) => {
    await initialize(request(body));

    expect(save).toHaveBeenCalledWith({
      data: expect.objectContaining({
        reference: "ref-1",
        cause_id: CAUSE_ID,
        user_id: userId,
        amount: 5000,
        tip_amount: 200,
        donor_name: "Ada",
        donor_email: "ada@example.com",
        message: "Keep going",
        referrer_code: "REF1",
      }),
    });
  });

  it("does not block checkout when saving fails", async () => {
    save.mockRejectedValueOnce(new Error("db down"));

    const res = await webInitialize(request(body));

    expect(res.status).toBe(200);
  });

  it("is saved by the bot route against the API campaign", async () => {
    await botInitialize(
      request({
        campaign_id: CAUSE_ID,
        amount: 5000,
        name: "Ada",
        email: "ada@example.com",
      }),
    );

    expect(save).toHaveBeenCalledWith({
      data: expect.objectContaining({
        reference: "ref-1",
        api_campaign_id: CAUSE_ID,
        amount: 5000,
      }),
    });
  });

  it.each([
    ["records the donation", 0, 200, 1],
    ["rejects a short charge", -100, 400, 0],
  ])(
    "bot verify without metadata %s",
    async (_case, offset, status, creates) => {
      const total = calculatePaymentBreakdown({
        amount: 5000,
        provider: "paystack",
      }).totalCharge;
      (Paystack.verifyTransactionFull as jest.Mock).mockResolvedValue({
        status: "success",
        amount: Math.round(total * 100) + offset,
        metadata: { referrer: "x" },
      });
      (
        prisma.paystack_payment_intents.findUnique as jest.Mock
      ).mockResolvedValue({
        api_campaign_id: CAUSE_ID,
        amount: 5000,
        tip_amount: 0,
        is_international: false,
        donor_email: "ada@example.com",
        is_anonymous: false,
      });
      (prisma.api_donations.create as jest.Mock).mockResolvedValue({
        id: "d1",
      });

      const res = await botVerify(request(null), {
        params: Promise.resolve({ reference: "ref-1" }),
      });

      expect(res.status).toBe(status);
      expect(prisma.api_donations.create).toHaveBeenCalledTimes(creates);
    },
  );

  it("sends the mobile checkout to Paystack unchanged", async () => {
    await mobileInitialize(request(body));

    expect(Paystack.initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 5000, causeId: CAUSE_ID }),
    );
  });
});
