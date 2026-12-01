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

  it("should NOT perform JIT creation if subaccount already provided", async () => {
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";

    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      compliance_paused: false,
    });

    const payload = {
      amount: 5000,
      email: "test@example.com",
      causeId: "cause-123",
      paymentProvider: "flutterwave",
      subaccounts: [{ subaccount: "RS_existing123", share: 500000 }],
    };

    const req = {
      json: jest.fn().mockResolvedValue(payload),
    } as any;

    await POST(req);

    expect(prisma.cause.findUnique).toHaveBeenCalledTimes(1);

    delete process.env.PAYSTACK_DISABLED;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(Flutterwave.createSubaccount).not.toHaveBeenCalled();
  });

  it("skips Flutterwave subaccount creation when the user already has an id", async () => {
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      userId: "user-123",
      compliance_paused: false,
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
        paymentProvider: "flutterwave",
        subaccounts: [],
      }),
    } as any;

    await POST(req);

    expect(Flutterwave.createSubaccount).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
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
});
