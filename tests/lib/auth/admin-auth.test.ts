jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    role: { findFirst: jest.fn(), findMany: jest.fn() },
    user: { findMany: jest.fn() },
  },
}));

import { getAdminEmails, isAdminOrManager } from "@/lib/auth/admin-auth";
import { prisma } from "@/lib/prisma";

const mockPrisma = prisma as unknown as {
  role: { findFirst: jest.Mock; findMany: jest.Mock };
  user: { findMany: jest.Mock };
};

describe("admin-auth", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ["admin", true],
    ["manager", true],
    ["user", false],
  ])("isAdminOrManager for %s is %s", async (role, expected) => {
    mockPrisma.role.findFirst.mockResolvedValue({ role });

    expect(await isAdminOrManager("user-1")).toBe(expected);
  });

  it("returns admin emails", async () => {
    mockPrisma.role.findMany.mockResolvedValue([{ user_id: "admin-1" }]);
    mockPrisma.user.findMany.mockResolvedValue([
      { email: "admin@example.com" },
    ]);

    expect(await getAdminEmails()).toEqual(["admin@example.com"]);
  });

  it("returns no emails when there are no admins", async () => {
    mockPrisma.role.findMany.mockResolvedValue([]);

    expect(await getAdminEmails()).toEqual([]);
    expect(mockPrisma.user.findMany).not.toHaveBeenCalled();
  });
});
