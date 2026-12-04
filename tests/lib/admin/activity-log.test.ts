/** @jest-environment node */
jest.mock("@/lib/prisma", () => ({
  prisma: { logs: { create: jest.fn() } },
}));

import { logAdminActivity } from "@/lib/admin/activity-log";
import { prisma } from "@/lib/prisma";

const create = prisma.logs.create as jest.Mock;

describe("logAdminActivity", () => {
  beforeEach(() => jest.clearAllMocks());

  it("creates a log entry", async () => {
    create.mockResolvedValue({});

    await logAdminActivity("block-user", "admin-1");

    expect(create).toHaveBeenCalledWith({
      data: {
        action: "block-user",
        admin_id: "admin-1",
        created_at: expect.any(Date),
      },
    });
  });

  it("does not throw when logging fails", async () => {
    create.mockRejectedValue(new Error("db error"));

    await expect(
      logAdminActivity("block-user", "admin-1"),
    ).resolves.toBeUndefined();
  });
});
