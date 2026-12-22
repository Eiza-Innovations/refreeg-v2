/** @jest-environment node */
import { NextRequest } from "next/server";
import { POST } from "@/app/api/push/subscriptions/route";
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
    deleteMany: jest.fn(),
    createMany: jest.fn(),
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
    expect(tx.web_push_subscriptions.deleteMany).toHaveBeenCalledWith({
      where: {
        endpoint,
        OR: [
          { user_id: { not: "user-1" } },
          { p256dh: { not: p256dh } },
          { auth: { not: key } },
        ],
      },
    });
    expect(tx.web_push_subscriptions.createMany).toHaveBeenCalledWith({
      data: [{ endpoint, user_id: "user-1", p256dh, auth: key }],
      skipDuplicates: true,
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
});
