import { POST } from "@/app/api/payments/initialize/route";
import { prisma } from "@/lib/prisma";
import Flutterwave from "@/services/flutterwave";

jest.mock("next/server", () => ({
  NextResponse: {
    json: jest.fn().mockImplementation((body, init) => {
      return {
        json: async () => body,
        status: init?.status || 200,
      };
    }),
  },
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock("@/services/flutterwave", () => ({
  __esModule: true,
  default: {
    listBanks: jest.fn(),
    getBankCode: jest.fn(),
    createSubaccount: jest.fn(),
    findSubaccountByAccountNumber: jest.fn(),
    initializeTransaction: jest
      .fn()
      .mockResolvedValue({ status: "success", data: "test" }),
  },
}));

jest.mock("@/services/payment-provider", () => ({
  initializeTransaction: jest
    .fn()
    .mockResolvedValue({ status: "success", data: "provider-test" }),
}));

jest.mock("@/lib/auth/session-user", () => ({
  getSessionUser: jest.fn().mockResolvedValue({
    id: "session-user-1",
    email: "session@example.com",
    name: "Session User",
  }),
}));

import { initializeTransaction } from "@/services/payment-provider";
import { getSessionUser } from "@/lib/auth/session-user";

describe("POST /api/payments/initialize", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should perform JIT Flutterwave subaccount creation for existing users with valid bank details", async () => {
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";

    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      userId: "user-123",
      compliance_paused: false,
      status: "approved",
      deleted_at: null,
    });

    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: "user-123",
      accountNumber: "1234567890",
      bankName: "Access Bank",
      fullName: "Test User",
      subAccountCode: "ACCT_paystack123",
      flutterwaveSubAccountId: null,
    });

    (Flutterwave.getBankCode as jest.Mock).mockResolvedValue("044");

    (Flutterwave.createSubaccount as jest.Mock).mockResolvedValue({
      subaccount_id: "RS_flutterwave123",
    });

    const payload = {
      amount: 5000,
      email: "test@example.com",
      causeId: "cause-123",
      paymentProvider: "flutterwave",
      subaccounts: [],
    };

    const req = {
      json: jest.fn().mockResolvedValue(payload),
    } as any;

    const res = await POST(req);
    const json = await res.json();

    expect(prisma.cause.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "cause-123" } }),
    );
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "user-123" } }),
    );
    expect(Flutterwave.getBankCode).toHaveBeenCalledWith("Access Bank");
    expect(Flutterwave.createSubaccount).toHaveBeenCalledWith(
      expect.objectContaining({
        account_number: "1234567890",
        bank_code: "044",
        business_name: "Test User",
      }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "user-123" },
        data: { flutterwaveSubAccountId: "RS_flutterwave123" },
      }),
    );

    expect(json.success).toBe(true);

    delete process.env.PAYSTACK_DISABLED;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
  });

  it("ignores attacker-supplied subaccounts, _flutterwaveSubAccountId, and id on cause donations", async () => {
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";

    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      userId: "user-123",
      compliance_paused: false,
      status: "approved",
      deleted_at: null,
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: "user-123",
      accountNumber: "1234567890",
      bankName: "Access Bank",
      fullName: "Test User",
      subAccountCode: "ACCT_real_owner",
      flutterwaveSubAccountId: "RS_real_owner",
    });

    const req = {
      json: jest.fn().mockResolvedValue({
        amount: 5000,
        email: "test@example.com",
        causeId: "cause-123",
        id: "attacker-spoofed-user",
        channels: ["apple_pay"],
        paymentProvider: "flutterwave",
        subaccounts: [{ subaccount: "RS_attacker", share: 500000 }],
        _flutterwaveSubAccountId: "RS_attacker_override",
      }),
    } as any;

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(Flutterwave.createSubaccount).not.toHaveBeenCalled();
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.not.objectContaining({
        channels: ["apple_pay"],
      }),
      "flutterwave",
    );
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "session-user-1",
        subaccounts: [{ subaccount: "RS_real_owner", share: 500000 }],
      }),
      "flutterwave",
    );

    delete process.env.PAYSTACK_DISABLED;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
  });

  it("skips Flutterwave subaccount creation when the user already has an id", async () => {
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      userId: "user-123",
      compliance_paused: false,
      status: "approved",
      deleted_at: null,
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      accountNumber: "1234567890",
      bankName: "Access Bank",
      fullName: "Test User",
      subAccountCode: "ACCT_paystack123",
      flutterwaveSubAccountId: "RS_existing",
    });

    const req = {
      json: jest.fn().mockResolvedValue({
        amount: 5000,
        email: "test@example.com",
        causeId: "cause-123",
        subaccounts: [],
      }),
    } as any;

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.provider).toBe("flutterwave");
    expect(Flutterwave.createSubaccount).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    delete process.env.PAYSTACK_DISABLED;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
  });

  it("strips client-controlled channels and pledgeFlow hooks before initializing", async () => {
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      userId: "user-123",
      compliance_paused: false,
      status: "approved",
      deleted_at: null,
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      subAccountCode: "ACCT_paystack123",
      flutterwaveSubAccountId: null,
    });

    const req = {
      headers: new Headers({ "x-forwarded-for": "198.51.100.80" }),
      json: jest.fn().mockResolvedValue({
        amount: 5000,
        email: "test@example.com",
        causeId: "cause-123",
        channels: ["apple_pay"],
        pledgeFlow: "scheduled_charge",
        pledgeId: "pledge-999",
        pledgeFutureAmount: 50000,
        reminderDate: "2026-12-31",
      }),
    } as any;

    const res = await POST(req);
    expect(res.status).toBe(200);

    const passedData = (initializeTransaction as jest.Mock).mock.calls[0][0];
    expect(passedData.channels).toBeUndefined();
    expect(passedData.pledgeFlow).toBeUndefined();
    expect(passedData.pledgeId).toBeUndefined();
    expect(passedData.pledgeFutureAmount).toBeUndefined();
    expect(passedData.reminderDate).toBeUndefined();
  });

  it("rejects external callbackUrl and unrecognized subscription plans with 400", async () => {
    const badCallbackRes = await POST({
      headers: new Headers({ "x-forwarded-for": "198.51.100.78" }),
      nextUrl: { origin: "https://spoofed-host.example.com" },
      json: jest.fn().mockResolvedValue({
        amount: 5000,
        email: "test@example.com",
        causeId: "cause-123",
        callbackUrl: "https://spoofed-host.example.com/steal",
      }),
    } as any);
    expect(badCallbackRes.status).toBe(400);

    const originalEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    try {
      const localhostProdRes = await POST({
        headers: new Headers({ "x-forwarded-for": "198.51.100.81" }),
        json: jest.fn().mockResolvedValue({
          amount: 5000,
          email: "test@example.com",
          causeId: "cause-123",
          callbackUrl: "http://localhost:3000/causes/123/payment/verify",
        }),
      } as any);
      expect(localhostProdRes.status).toBe(400);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV =
        originalEnv;
    }

    const badPlanRes = await POST({
      headers: new Headers({ "x-forwarded-for": "198.51.100.79" }),
      json: jest.fn().mockResolvedValue({
        amount: 5000,
        email: "test@example.com",
        causeId: "cause-123",
        plan: "PLN_untrusted",
      }),
    } as any);
    expect(badPlanRes.status).toBe(400);
  });

  it("rate limits excessive initialize requests from the same IP", async () => {
    const headers = new Headers({ "x-forwarded-for": "198.51.100.77" });
    for (let i = 0; i < 20; i++) {
      const res = await POST({
        headers,
        json: jest.fn().mockResolvedValue({}),
      } as any);
      expect(res.status).toBe(400);
    }

    const blocked = await POST({
      headers,
      json: jest.fn().mockResolvedValue({}),
    } as any);
    expect(blocked.status).toBe(429);
  });

  it("auto-selects flutterwave for international donations when both providers are ready", async () => {
    delete process.env.PAYSTACK_DISABLED;
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_flw";

    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      userId: "user-123",
      compliance_paused: false,
      status: "approved",
      deleted_at: null,
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: "user-123",
      accountNumber: "1234567890",
      bankName: "Access Bank",
      fullName: "Test User",
      subAccountCode: "ACCT_paystack123",
      flutterwaveSubAccountId: "RS_flw123",
    });

    const res = await POST({
      headers: new Headers({ "x-forwarded-for": "198.51.100.90" }),
      json: jest.fn().mockResolvedValue({
        amount: 5000,
        email: "donor@example.com",
        causeId: "cause-123",
        isInternational: true,
      }),
    } as any);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.provider).toBe("flutterwave");
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ paymentProvider: "flutterwave" }),
      "flutterwave",
    );

    delete process.env.FLUTTERWAVE_SECRET_KEY;
  });

  it("fails over silently to flutterwave when paystack initialization throws", async () => {
    delete process.env.PAYSTACK_DISABLED;
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_flw";

    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      userId: "user-123",
      compliance_paused: false,
      status: "approved",
      deleted_at: null,
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: "user-123",
      accountNumber: "1234567890",
      bankName: "Access Bank",
      fullName: "Test User",
      subAccountCode: "ACCT_paystack123",
      flutterwaveSubAccountId: "RS_flw123",
    });

    (initializeTransaction as jest.Mock)
      .mockRejectedValueOnce(new Error("Paystack timeout"))
      .mockResolvedValueOnce({ status: "success", reference: "flw_ref_123" });

    const res = await POST({
      headers: new Headers({ "x-forwarded-for": "198.51.100.91" }),
      json: jest.fn().mockResolvedValue({
        amount: 5000,
        email: "donor@example.com",
        causeId: "cause-123",
        isInternational: false,
      }),
    } as any);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.provider).toBe("flutterwave");
    expect(initializeTransaction).toHaveBeenCalledTimes(2);
    expect(initializeTransaction).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ paymentProvider: "paystack" }),
      "paystack",
    );
    expect(initializeTransaction).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ paymentProvider: "flutterwave" }),
      "flutterwave",
    );

    delete process.env.FLUTTERWAVE_SECRET_KEY;
  });
});
