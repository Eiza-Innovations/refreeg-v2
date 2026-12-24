/** @jest-environment node */
import { NextRequest } from "next/server";
import { POST, DELETE } from "@/app/api/push/subscriptions/route";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/auth/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { $transaction: jest.fn() },
}));

const db = prisma as unknown as { $transaction: jest.Mock };
const user = auth as unknown as jest.Mock;
const endpoint = "https://fcm.googleapis.com/fcm/send/test";
const p256dh = Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString(
  "base64url",
);
const key = Buffer.alloc(16).toString("base64url");
const tx = {
  $queryRaw: jest.fn(),
  web_push_subscriptions: {
    findUnique: jest.fn(),
    count: jest.fn(),
    delete: jest.fn(),
    create: jest.fn(),
  },
  web_push_registration_limits: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
  },
};
function request(expectedUserId = "user-1") {
  return new NextRequest("http://localhost/api/push/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint,
      keys: { p256dh, auth: key },
      expectedUserId,
    }),
  });
}

describe("subscription registration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    tx.web_push_subscriptions.findUnique.mockResolvedValue(null);
    tx.web_push_subscriptions.count.mockResolvedValue(0);
    tx.web_push_registration_limits.findUnique.mockResolvedValue(null);
    user.mockResolvedValue({ user: { id: "user-1" } });
    db.$transaction.mockImplementation(async (callback) => callback(tx));
  });

  it("uses a bounded transaction and idempotent insert under the endpoint lock", async () => {
    expect((await POST(request())).status).toBe(200);
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 10_000,
      timeout: 15_000,
    });
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.web_push_subscriptions.create).toHaveBeenCalledWith({
      data: { endpoint, user_id: "user-1", p256dh, auth: key },
    });
  });

  it("refuses a request crossing an account switch", async () => {
    expect((await POST(request("old-user"))).status).toBe(409);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("reports a transient timeout as retryable without leaking credentials", async () => {
    db.$transaction.mockRejectedValueOnce({ code: "P2028", message: endpoint });
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Could not register browser notifications. Please try again.",
    });
  });
  it("rejects a different account attempting to replace an endpoint with different keys", async () => {
    tx.web_push_subscriptions.findUnique.mockResolvedValue({
      id: "old",
      user_id: "other",
      p256dh: "different",
      auth: key,
    });
    expect((await POST(request())).status).toBe(409);
    expect(tx.web_push_subscriptions.delete).not.toHaveBeenCalled();
  });

  it("enforces a per-account subscription quota", async () => {
    tx.web_push_subscriptions.count.mockResolvedValue(10);
    expect((await POST(request())).status).toBe(429);
    expect(tx.web_push_subscriptions.create).not.toHaveBeenCalled();
  });

  it("enforces a registration window", async () => {
    tx.web_push_registration_limits.findUnique.mockResolvedValue({
      window_start: new Date(),
      attempts: 20,
    });
    expect((await POST(request())).status).toBe(429);
    expect(tx.web_push_subscriptions.create).not.toHaveBeenCalled();
  });

  it("does not report successful removal of another user's subscription", async () => {
    tx.web_push_subscriptions.findUnique.mockResolvedValue({
      id: "old",
      user_id: "other",
    });
    const res = await DELETE(
      new NextRequest("http://localhost/api/push/subscriptions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      }),
    );
    expect(res.status).toBe(409);
    expect(tx.web_push_subscriptions.delete).not.toHaveBeenCalled();
  });
});
