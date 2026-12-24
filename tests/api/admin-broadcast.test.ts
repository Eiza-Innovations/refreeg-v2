jest.mock("next/server", () => ({
  NextResponse: {
    json: jest.fn().mockImplementation((body, init) => ({
      json: async () => body,
      status: init?.status || 200,
      headers: init?.headers || {},
    })),
  },
}));

import type { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/admin/notifications/broadcast/route";
import { auth } from "@/lib/auth/auth";
import { isAdminOrManager } from "@/lib/auth/admin-auth";
import * as deviceTokenService from "@/lib/notifications/device-token-service";
import * as fcmService from "@/lib/notifications/fcm-service";
import { prisma } from "@/lib/prisma";
const events = prisma.web_push_events as unknown as {
  createMany: jest.Mock;
  findUnique: jest.Mock;
  update: jest.Mock;
  updateMany: jest.Mock;
};
jest.mock("@/lib/prisma", () => ({
  prisma: {
    web_push_subscriptions: { count: jest.fn().mockResolvedValue(0) },
    web_push_events: {
      createMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

function makeRequest(payload: unknown): NextRequest {
  return {
    json: jest.fn().mockResolvedValue(payload),
  } as unknown as NextRequest;
}

jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/auth/admin-auth", () => ({
  isAdminOrManager: jest.fn(),
}));

jest.mock("@/lib/notifications/device-token-service", () => ({
  getDeviceTokenStats: jest.fn(),
  getDeviceTokensForBroadcast: jest.fn(),
}));

jest.mock("@/lib/notifications/fcm-service", () => ({
  sendPushMulticast: jest.fn(),
  sendPushToUser: jest.fn(),
}));

jest.mock("@/lib/notifications/notification-service", () => ({
  createNotification: jest.fn(),
  createNotificationsBatch: jest.fn().mockResolvedValue(2),
}));

describe("Admin Broadcast API: /api/admin/notifications/broadcast", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    events.createMany.mockResolvedValue({ count: 1 });
  });

  describe("GET /api/admin/notifications/broadcast", () => {
    it("should return 401 if not logged in", async () => {
      (auth as jest.Mock).mockResolvedValue(null);

      const res = await GET();
      expect(res.status).toBe(401);
    });

    it("should return 403 if not admin or manager", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "user-reg" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(false);

      const res = await GET();
      expect(res.status).toBe(403);
    });

    it("should return device stats when authorized", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "admin-1" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      (deviceTokenService.getDeviceTokenStats as jest.Mock).mockResolvedValue({
        total: 15,
        android: 12,
        ios: 3,
        web: 0,
      });

      const res = await GET();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.stats.total).toBe(15);
      expect(json.data.stats.android).toBe(12);
    });
  });

  describe("POST /api/admin/notifications/broadcast", () => {
    it("should return 401 if not logged in", async () => {
      (auth as jest.Mock).mockResolvedValue(null);

      const res = await POST(makeRequest({ title: "Hello", message: "World" }));
      expect(res.status).toBe(401);
    });

    it("should return 403 if not admin or manager", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "user-reg" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(false);

      const res = await POST(makeRequest({ title: "Hello", message: "World" }));
      expect(res.status).toBe(403);
    });

    it("should reject non-object JSON payloads", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "admin-1" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);

      const res = await POST(makeRequest(null));
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain("Invalid JSON");
    });

    it("should reject empty title or message", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "admin-1" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);

      const res = await POST(makeRequest({ title: "", message: "" }));
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain("Notification title is required");
    });

    it("should reject non-http image URLs", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "admin-1" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);

      const res = await POST(
        makeRequest({
          title: "Urgent Relief",
          message: "Support families today.",
          imageUrl: "javascript:alert(1)",
        }),
      );
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain("http(s)");
    });

    it("should return empty result when no registered devices match audience", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "admin-1" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      (
        deviceTokenService.getDeviceTokensForBroadcast as jest.Mock
      ).mockResolvedValue([]);

      const res = await POST(
        makeRequest({
          title: "Urgent Relief",
          message: "Support families today.",
          audience: "creators",
        }),
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.targetedDevices).toBe(0);
      expect(json.data.sentCount).toBe(0);
      expect(fcmService.sendPushMulticast).not.toHaveBeenCalled();
      expect(events.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [
            expect.objectContaining({
              kind: "broadcast",
              payload: expect.objectContaining({ audience: "creators" }),
            }),
          ],
          skipDuplicates: true,
        }),
      );
    });

    it("should broadcast once and write deduplicated in-app notifications without double push", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "admin-1" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);

      (
        deviceTokenService.getDeviceTokensForBroadcast as jest.Mock
      ).mockResolvedValue([
        { token: "fcm-tok-1", userId: "user-1", platform: "android" },
        { token: "fcm-tok-2", userId: "user-1", platform: "ios" },
        { token: "fcm-tok-3", userId: "user-2", platform: "ios" },
      ]);

      (fcmService.sendPushMulticast as jest.Mock).mockResolvedValue({
        success: true,
        sentCount: 3,
        failureCount: 0,
      });

      const res = await POST(
        makeRequest({
          title: "Urgent Flood Relief",
          message: "Please support affected families in Maiduguri.",
          audience: "all",
        }),
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.targetedDevices).toBe(3);
      expect(json.data.sentCount).toBe(3);
      expect(fcmService.sendPushMulticast).toHaveBeenCalledWith(
        expect.objectContaining({
          tokens: ["fcm-tok-1", "fcm-tok-2", "fcm-tok-3"],
          title: "Urgent Flood Relief",
          body: "Please support affected families in Maiduguri.",
        }),
      );
      expect(events.createMany).toHaveBeenCalledTimes(1);
      expect(events.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [
            expect.objectContaining({
              key: expect.stringMatching(/^broadcast:/),
              kind: "broadcast",
              payload: expect.objectContaining({
                title: "Urgent Flood Relief",
                message: "Please support affected families in Maiduguri.",
                audience: "all",
              }),
            }),
          ],
        }),
      );
      expect(fcmService.sendPushToUser).not.toHaveBeenCalled();
    });
    it("uses the complete fingerprint for broadcasts without a request ID", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "admin-1" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      (
        deviceTokenService.getDeviceTokensForBroadcast as jest.Mock
      ).mockResolvedValue([]);

      const payload = { title: "Update", message: "News" };
      const first = await POST(
        makeRequest({ ...payload, imageUrl: "https://example.com/one.png" }),
      );
      expect(first.status).toBe(200);
      const [a] = events.createMany.mock.calls[0][0].data;
      const result = await first.json();
      events.createMany
        .mockImplementationOnce(async ({ data: [event] }) => ({
          count: Number(event.key !== a.key),
        }))
        .mockImplementationOnce(async ({ data: [event] }) => ({
          count: Number(event.key !== a.key),
        }));
      events.findUnique.mockResolvedValue({
        request_hash: a.request_hash,
        mobile_status: "finished",
        mobile_result: result.data,
      });

      const second = await POST(
        makeRequest({ ...payload, imageUrl: "https://example.com/two.png" }),
      );
      const retry = await POST(
        makeRequest({ ...payload, imageUrl: "https://example.com/one.png" }),
      );

      expect(second.status).toBe(200);
      expect(retry.status).toBe(200);
      const [b] = events.createMany.mock.calls[1][0].data;
      const [c] = events.createMany.mock.calls[2][0].data;
      expect(a.key).toBe(`broadcast:${a.request_hash}`);
      expect(b.key).toBe(`broadcast:${b.request_hash}`);
      expect(a.key).not.toBe(b.key);
      expect(c.key).toBe(a.key);
      expect(events.update).toHaveBeenCalledTimes(2);
    });
    it("does not send FCM a second time for an already claimed request", async () => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "admin-1" } });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      events.createMany.mockResolvedValueOnce({ count: 0 });
      events.findUnique.mockResolvedValue({ mobile_status: "sending" });
      const response = await POST(
        makeRequest({ title: "Update", message: "News", requestId: "same" }),
      );
      expect(response.status).toBe(202);
      expect(fcmService.sendPushMulticast).not.toHaveBeenCalled();
    });
  });
});
