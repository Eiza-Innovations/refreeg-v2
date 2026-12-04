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
      findUnique: jest.fn().mockResolvedValue(null),
    },
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock("@/lib/causes/proof-milestones", () => ({
  assertCauseAcceptingDonations: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/services/payment-provider", () => ({
  initializeTransaction: jest.fn(),
}));

jest.mock("@/lib/auth/session-user", () => ({
  getSessionUser: jest.fn().mockResolvedValue(null),
}));

import { POST } from "@/app/api/payments/initialize/route";
import { initializeTransaction } from "@/services/payment-provider";
import {
  isPaystackAvailable,
  recordPaystackFailure,
  resetPaystackCircuit,
} from "@/lib/payments/paystack-availability";

function makeRequest(payload: Record<string, unknown>) {
  return { json: jest.fn().mockResolvedValue(payload) } as any;
}

async function post(payload: Record<string, unknown>) {
  const res = await POST(makeRequest(payload));
  return { status: res.status, body: await res.json() };
}

const basePayload = {
  amount: 5000,
  email: "giver@example.com",
  causeId: "cause-1",
  id: "giver-1",
  full_name: "Adaeze",
  paymentProvider: "paystack",
  subaccounts: [],
};

describe("POST /api/payments/initialize: Paystack and Flutterwave side by side", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    resetPaystackCircuit();
    delete process.env.PAYSTACK_DISABLED;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    (initializeTransaction as jest.Mock).mockResolvedValue({
      authorization_url: "https://checkout.paystack.com/abc",
      reference: "ref_1",
    });
  });

  afterAll(() => {
    process.env = { ...originalEnv };
  });

  it("defaults to Paystack when the client omits the provider", async () => {
    const { paymentProvider, ...withoutProvider } = basePayload;

    const res = await post(withoutProvider);

    expect(res.status).toBe(200);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ paymentProvider: "paystack" }),
      "paystack",
    );
  });

  it("routes international donations to Flutterwave while Paystack is healthy", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";

    const res = await post({
      ...basePayload,
      isInternational: true,
    });

    expect(res.status).toBe(200);
    expect(res.body.provider).toBe("flutterwave");
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ paymentProvider: "flutterwave" }),
      "flutterwave",
    );
  });

  it("accepts Flutterwave while the PAYSTACK_DISABLED kill switch is on", async () => {
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";

    const res = await post({
      ...basePayload,
      paymentProvider: "flutterwave",
    });

    expect(res.status).toBe(200);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ paymentProvider: "flutterwave" }),
      "flutterwave",
    );
  });

  it("accepts Flutterwave once the circuit breaker has opened", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";
    recordPaystackFailure();
    recordPaystackFailure();
    recordPaystackFailure();
    expect(isPaystackAvailable()).toBe(false);

    const res = await post({
      ...basePayload,
      paymentProvider: "flutterwave",
    });

    expect(res.status).toBe(200);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ paymentProvider: "flutterwave" }),
      "flutterwave",
    );
  });

  it("auto-routes to Flutterwave when Paystack is disabled", async () => {
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";

    const res = await post(basePayload);

    expect(res.status).toBe(200);
    expect(res.body.provider).toBe("flutterwave");
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ paymentProvider: "flutterwave" }),
      "flutterwave",
    );
  });

  it("counts a thrown Paystack initialization toward the breaker when no fallback is configured", async () => {
    const timeout = new Error("connect ETIMEDOUT api.paystack.co");
    (initializeTransaction as jest.Mock)
      .mockRejectedValueOnce(timeout)
      .mockRejectedValueOnce(timeout)
      .mockRejectedValueOnce(timeout)
      .mockResolvedValue({
        authorization_url: "https://checkout.flutterwave.com/abc",
        reference: "ref_fw_1",
      });

    for (let i = 0; i < 3; i++) {
      const res = await post(basePayload);
      expect(res.status).toBe(503);
      expect(res.body.code).toBe("provider_unavailable");
      expect(res.body.fallbackAvailable).toBe(false);
    }

    expect(isPaystackAvailable()).toBe(false);
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";
    const fallback = await post(basePayload);
    expect(fallback.status).toBe(200);
    expect(fallback.body.provider).toBe("flutterwave");
    expect(initializeTransaction).toHaveBeenLastCalledWith(
      expect.objectContaining({ paymentProvider: "flutterwave" }),
      "flutterwave",
    );
  });

  it("does not offer the fallback for user or business errors", async () => {
    const res = await post({ amount: 50, email: "giver@example.com" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBeUndefined();
    expect(res.body.fallbackAvailable).toBeUndefined();
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("returns 503 when both Paystack and Flutterwave are unavailable", async () => {
    process.env.PAYSTACK_DISABLED = "true";

    const res = await post(basePayload);

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("provider_unavailable");
    expect(res.body.fallbackAvailable).toBe(false);
    expect(initializeTransaction).not.toHaveBeenCalled();
  });
});
