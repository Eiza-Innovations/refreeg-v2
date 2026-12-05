/** @jest-environment node */
jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    logs: {
      findMany: jest.fn(),
      groupBy: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/auth/admin-auth", () => ({
  isAdminOrManager: jest.fn(),
}));

import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { isAdminOrManager } from "@/lib/auth/admin-auth";
import * as databaseActions from "@/actions/admin/database-actions";

const { listAdminLogs, getRecentAdminActions, getAdminActionStats } =
  databaseActions;
const mockAuth = auth as jest.Mock;
const mockIsAdminOrManager = isAdminOrManager as jest.Mock;
const mockPrisma = prisma as unknown as {
  logs: {
    findMany: jest.Mock;
    groupBy: jest.Mock;
  };
  user: { findMany: jest.Mock };
};

describe("database-actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: "admin-1" } });
    mockIsAdminOrManager.mockResolvedValue(true);
  });

  it("exports only the authenticated log readers", () => {
    expect(Object.keys(databaseActions).sort()).toEqual([
      "getAdminActionStats",
      "getRecentAdminActions",
      "listAdminLogs",
    ]);
  });

  describe("listAdminLogs", () => {
    it("returns logs enriched with admin emails", async () => {
      const createdAt = new Date("2024-06-01T12:00:00.000Z");
      mockPrisma.logs.findMany.mockResolvedValue([
        {
          id: "log-1",
          action: "block-user",
          admin_id: "admin-1",
          created_at: createdAt,
        },
      ]);
      mockPrisma.user.findMany.mockResolvedValue([
        { id: "admin-1", email: "admin@example.com", fullName: "Admin" },
      ]);

      const result = await listAdminLogs(10);

      expect(result).toEqual([
        {
          email: "admin@example.com",
          action: "block-user",
          created_at: createdAt.toISOString(),
        },
      ]);
    });

    it("throws when caller is unauthorized", async () => {
      mockAuth.mockResolvedValue(null);

      await expect(listAdminLogs()).rejects.toThrow("Unauthorized");
    });

    it("throws when caller lacks admin or manager role", async () => {
      mockIsAdminOrManager.mockResolvedValue(false);

      await expect(listAdminLogs()).rejects.toThrow(
        "Unauthorized: Admin or Manager role required",
      );
    });
  });

  describe("getRecentAdminActions", () => {
    it("returns recent actions for authorized users", async () => {
      const logs = [{ id: "log-1", action: "block-user" }];
      mockPrisma.logs.findMany.mockResolvedValue(logs);

      expect(await getRecentAdminActions(5)).toEqual(logs);
    });

    it("returns an empty array when session is missing", async () => {
      mockAuth.mockResolvedValue(null);

      expect(await getRecentAdminActions()).toEqual([]);
    });
  });

  describe("getAdminActionStats", () => {
    it("returns grouped action counts", async () => {
      mockPrisma.logs.groupBy.mockResolvedValue([
        { action: "block-user", _count: { id: 3 } },
      ]);

      const result = await getAdminActionStats(30);

      expect(result).toEqual([{ action: "block-user", count: 3 }]);
    });

    it("throws when caller lacks permission", async () => {
      mockIsAdminOrManager.mockResolvedValue(false);

      await expect(getAdminActionStats()).rejects.toThrow(
        "Unauthorized: Admin or Manager role required",
      );
    });
  });
});
