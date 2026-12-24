/** @jest-environment node */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    web_push_deliveries: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      count: jest.fn(),
    },
    web_push_subscriptions: { deleteMany: jest.fn() },
    web_push_daily_claims: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));
jest.mock("web-push", () => ({
  __esModule: true,
  default: { sendNotification: jest.fn() },
}));

import { prisma } from "@/lib/prisma";
import webpush from "web-push";
import {
  cleanupWebPushDeliveries,
  deliverPendingWebPushes,
} from "@/lib/notifications/web-push-delivery";
import { defaultWebPushPreferences } from "@/lib/notifications/web-push-policy";

const db = prisma as any;
const send = webpush.sendNotification as jest.Mock;
const originals = { ...process.env };

function job(id: string) {
  return {
    id,
    status: "pending",
    lease_token: null,
    attempts: 0,
    next_attempt_at: new Date(),
    lease_until: null,
    notification: {
      id: "n",
      user_id: "u",
      title: "Gift",
      message: "Received",
      created_at: new Date(),
      data: { webCategory: "campaign_funding", url: "/dashboard" },
    },
    subscription: {
      id,
      user_id: "u",
      endpoint: "https://fcm.googleapis.com/fcm/send/" + id,
      p256dh: "test",
      auth: "test",
      user: { isBlocked: false, webPushPreferences: defaultWebPushPreferences },
    },
  };
}

describe("per-subscription web delivery", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(new Date("2026-12-22T12:00:00Z"));
    process.env.VAPID_PUBLIC_KEY = "test";
    process.env.VAPID_PRIVATE_KEY = "test";
    process.env.VAPID_SUBJECT = "mailto:test@example.com";
  });
  afterEach(() => {
    process.env = { ...originals };
    jest.useRealTimers();
  });
  it("retries only the failed subscription", async () => {
    const jobs = [job("a"), job("b")];
    db.web_push_deliveries.findMany.mockImplementation(async () =>
      jobs.filter(
        (j) => j.status === "pending" && j.next_attempt_at <= new Date(),
      ),
    );
    db.web_push_deliveries.findUnique.mockImplementation(
      async ({ where }: any) => jobs.find((j) => j.id === where.id),
    );
    db.web_push_deliveries.updateMany.mockImplementation(
      async ({ where, data }: any) => {
        const row = jobs.find((j) => j.id === where.id);
        if (
          !row ||
          row.status !== "pending" ||
          (where.lease_token && row.lease_token !== where.lease_token)
        )
          return { count: 0 };
        const { attempts, ...rest } = data;
        Object.assign(row, rest);
        if (attempts) row.attempts += attempts.increment;
        return { count: 1 };
      },
    );
    send
      .mockImplementationOnce(async () => ({}))
      .mockRejectedValueOnce({ statusCode: 503 });
    await deliverPendingWebPushes();
    expect(jobs[0].status).toBe("sent");
    expect(jobs[1].status).toBe("pending");
    expect(send).toHaveBeenCalledTimes(2);
    jest.setSystemTime(new Date("2026-12-22T12:03:00Z"));
    send.mockResolvedValueOnce({});
    await deliverPendingWebPushes();
    expect(jobs[1].status).toBe("sent");
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls[2][0].endpoint).toContain("/b");
  });
  it("does not send when another worker holds the lease", async () => {
    db.web_push_deliveries.findMany.mockResolvedValue([{ id: "a" }]);
    db.web_push_deliveries.updateMany.mockResolvedValue({ count: 0 });
    await deliverPendingWebPushes();
    expect(send).not.toHaveBeenCalled();
  });

  it("marks an expired notification without sending it", async () => {
    const row = job("a");
    row.notification.created_at = new Date("2026-12-20T12:00:00Z");
    db.web_push_deliveries.findMany.mockResolvedValue([{ id: row.id }]);
    db.web_push_deliveries.updateMany.mockImplementation(
      async ({ data }: any) => {
        Object.assign(row, data);
        return { count: 1 };
      },
    );
    db.web_push_deliveries.findUnique.mockResolvedValue(row);
    await deliverPendingWebPushes();
    expect(row.status).toBe("expired");
    expect(send).not.toHaveBeenCalled();
  });

  it("expires pending rows and removes old terminal rows in bounded batches", async () => {
    process.env.PUSH_DELIVERY_RETENTION_DAYS = "60";
    db.web_push_deliveries.findMany
      .mockResolvedValueOnce([{ id: "stale" }])
      .mockResolvedValueOnce([{ id: "old" }]);
    db.web_push_deliveries.updateMany.mockResolvedValue({ count: 1 });
    db.web_push_deliveries.deleteMany.mockResolvedValue({ count: 1 });
    db.web_push_daily_claims.findMany.mockResolvedValue([]);
    const now = new Date("2026-12-22T12:00:00Z");
    expect(await cleanupWebPushDeliveries(now)).toEqual({
      expiredPending: 1,
      deletedTerminal: 1,
      deletedDailyClaims: 0,
    });
    expect(db.web_push_deliveries.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "expired" }),
      }),
    );
    expect(db.web_push_deliveries.findMany.mock.calls[1][0]).toMatchObject({
      where: { finished_at: { lt: new Date(now.getTime() - 60 * 86400000) } },
      take: 500,
    });
    expect(db.web_push_deliveries.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["old"] }, status: { not: "pending" } },
    });
  });
  it("releases a failed campaign reservation instead of permanently cancelling the next eligible notification", async () => {
    const row = job("next");
    row.notification.data.webCategory = "new_campaigns";
    db.web_push_deliveries.findMany.mockResolvedValue([{ id: row.id }]);
    db.web_push_deliveries.findUnique.mockResolvedValue(row);
    db.web_push_deliveries.updateMany.mockImplementation(
      async ({ data }: any) => {
        Object.assign(row, data);
        return { count: 1 };
      },
    );
    db.web_push_daily_claims.findUnique.mockResolvedValue({
      notification_id: "failed",
      sent_at: null,
    });
    db.web_push_deliveries.count.mockResolvedValue(0);
    await deliverPendingWebPushes();
    expect(db.web_push_daily_claims.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          notification_id: "failed",
          sent_at: null,
        }),
      }),
    );
    expect(row.status).toBe("pending");
    expect(send).not.toHaveBeenCalled();
  });
});
