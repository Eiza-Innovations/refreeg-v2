import { recordPaymentOutcome } from "@/lib/campaign-analytics/funnel-server";
import { POST } from "@/app/api/webhooks/paystack/route";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { createSubscription } from "@/actions";
import crypto from "crypto";

jest.mock("@/lib/payments/payment-intents", () => ({
  clearDonorDetails: jest.fn(),
}));

jest.mock("@/lib/campaign-analytics/funnel-server", () => ({
  recordPaymentOutcome: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/payments/paystack-charge-processing", () => ({
  processSuccessfulCharge: jest.fn(),
}));

jest.mock("@/actions", () => ({
  createSubscription: jest.fn(),
}));

jest.mock("next/server", () => {
  class NextResponse {
    private body: string;
    status: number;
    constructor(body: unknown, init?: { status?: number }) {
      this.body = typeof body === "string" ? body : JSON.stringify(body);
      this.status = init?.status ?? 200;
    }
    async json() {
      return JSON.parse(this.body);
    }
  }
  return { NextResponse };
});

const SECRET = "sk_test_webhook_secret";

function signedRequest(payload: unknown, signature?: string) {
  const body = JSON.stringify(payload);
  return {
    text: jest.fn().mockResolvedValue(body),
    headers: {
      get: (name: string) =>
        name === "x-paystack-signature"
          ? (signature ??
            crypto.createHmac("sha512", SECRET).update(body).digest("hex"))
          : null,
    },
  } as any;
}

describe("Paystack webhook (awaited recording)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.PAYSTACK_SECRET_KEY = SECRET;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("rejects missing signature (400), invalid signatures (400), and missing secret (500)", async () => {
    const payload = { event: "charge.success", data: { reference: "ref_1" } };

    const missingSigRes = await POST({
      text: jest.fn().mockResolvedValue(JSON.stringify(payload)),
      headers: { get: () => null },
    } as any);
    expect(missingSigRes.status).toBe(400);

    const shortRes = await POST(signedRequest(payload, "bad-signature"));
    expect(shortRes.status).toBe(400);

    const sameLengthBadSig = "0".repeat(128);
    const mismatchRes = await POST(signedRequest(payload, sameLengthBadSig));
    expect(mismatchRes.status).toBe(400);

    delete process.env.PAYSTACK_SECRET_KEY;
    const missingSecretRes = await POST(
      signedRequest(payload, sameLengthBadSig),
    );
    expect(missingSecretRes.status).toBe(500);
    expect(processSuccessfulCharge).not.toHaveBeenCalled();
  });

  it("records the charge before answering 200", async () => {
    (processSuccessfulCharge as jest.Mock).mockResolvedValue({
      ok: true,
      reason: "donation_created",
    });

    const res = await POST(
      signedRequest({ event: "charge.success", data: { reference: "ref_1" } }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      message: "Charge recorded",
      reason: "donation_created",
    });

    expect(recordPaymentOutcome).toHaveBeenCalledWith("ref_1", {
      status: "success",
    });
    expect(processSuccessfulCharge).toHaveBeenCalledWith("ref_1");
  });

  it("answers 200 for terminal failures so Paystack stops retrying", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    (processSuccessfulCharge as jest.Mock).mockResolvedValue({
      ok: false,
      reason: "amount_mismatch",
    });

    const res = await POST(
      signedRequest({ event: "charge.success", data: { reference: "ref_2" } }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      message: "Charge not recorded",
      reason: "amount_mismatch",
    });
    errorSpy.mockRestore();
  });

  it("answers 200 for a charge the provider did not mark successful", async () => {
    (processSuccessfulCharge as jest.Mock).mockResolvedValue({
      ok: false,
      reason: "not_success",
    });

    const res = await POST(
      signedRequest({ event: "charge.success", data: { reference: "ref_3" } }),
    );

    expect(res.status).toBe(200);
  });

  it("answers 500 on a thrown error so Paystack redelivers", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    (processSuccessfulCharge as jest.Mock).mockRejectedValue(
      new Error("connect ECONNRESET"),
    );

    const res = await POST(
      signedRequest({ event: "charge.success", data: { reference: "ref_4" } }),
    );

    expect(res.status).toBe(500);
    errorSpy.mockRestore();
  });

  it("answers 500 for unknown failure reasons so Paystack redelivers", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    (processSuccessfulCharge as jest.Mock).mockResolvedValue({
      ok: false,
      reason: "ledger_write_timeout",
    });

    const res = await POST(
      signedRequest({ event: "charge.success", data: { reference: "ref_5" } }),
    );

    expect(res.status).toBe(500);
    errorSpy.mockRestore();
  });

  it("requires a reference on charge.success", async () => {
    const res = await POST(
      signedRequest({ event: "charge.success", data: {} }),
    );

    expect(res.status).toBe(400);
    expect(processSuccessfulCharge).not.toHaveBeenCalled();
  });

  it("awaits subscription creation and fails the delivery on error", async () => {
    (createSubscription as jest.Mock).mockResolvedValue({ id: "sub_1" });

    const okRes = await POST(
      signedRequest({
        event: "subscription.create",
        data: {
          subscription_code: "SUB_1",
          email_token: "tok_1",
          amount: 500000,
          plan: { interval: "monthly" },
          metadata: { cause_id: "cause-1", user_id: "user-1" },
        },
      }),
    );
    expect(okRes.status).toBe(200);
    expect(createSubscription).toHaveBeenCalledWith(
      expect.objectContaining({ cause_id: "cause-1", status: "active" }),
    );

    (createSubscription as jest.Mock).mockRejectedValue(
      new Error("duplicate key"),
    );
    const failRes = await POST(
      signedRequest({
        event: "subscription.create",
        data: {
          subscription_code: "SUB_2",
          amount: 500000,
          metadata: { cause_id: "cause-1" },
        },
      }),
    );
    expect(failRes.status).toBe(500);
  });
});
