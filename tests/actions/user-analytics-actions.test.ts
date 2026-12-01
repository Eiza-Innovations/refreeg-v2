/**
 * @jest-environment node
 */
jest.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
}));

jest.mock("@/lib/auth/admin-auth", () => ({
  requireAdminOrManager: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findMany: jest.fn(), count: jest.fn() },
    $queryRaw: jest.fn(),
  },
}));

import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { prisma } from "@/lib/prisma";
import { getUserAnalytics } from "@/actions/admin/user-analytics-actions";
import type { AnalyticsPeriod } from "@/types/campaign-analytics-types";

const mockRequireAdmin = requireAdminOrManager as jest.Mock;
const mockPrisma = prisma as unknown as {
  user: { findMany: jest.Mock; count: jest.Mock };
  $queryRaw: jest.Mock;
};

describe("getUserAnalytics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequireAdmin.mockResolvedValue(undefined);
    // A minute back: the window ends at "now", and its end is exclusive.
    const justBefore = new Date(Date.now() - 60_000);
    mockPrisma.user.findMany.mockResolvedValue([
      { createdAt: justBefore },
      { createdAt: justBefore },
    ]);
    // previous signups, total, at period start, blocked
    mockPrisma.user.count
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(109)
      .mockResolvedValueOnce(107)
      .mockResolvedValueOnce(3);
    mockPrisma.$queryRaw
      .mockResolvedValueOnce([{ count: 12 }])
      .mockResolvedValueOnce([{ count: 8 }]);
  });

  it("returns totals, active users and the sign-up trend", async () => {
    const result = await getUserAnalytics("year");

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      totalUsers: 109,
      usersAtPeriodStart: 107,
      blockedUsers: 3,
      activeUsers: { value: 12, previous: 8 },
      newUsers: { value: 2, previous: 5 },
    });
    expect(result.data?.series).toHaveLength(12);
    expect(
      result.data?.series.reduce((sum, point) => sum + point.count, 0),
    ).toBe(2);
  });

  it("only counts activity after the sign-up day", async () => {
    await getUserAnalytics("month");

    const sql = mockPrisma.$queryRaw.mock.calls[0][0];
    expect(sql.strings.join("?")).toContain(
      "a.day > (p.created_at AT TIME ZONE 'Africa/Lagos')::date",
    );
  });

  it("rejects an unknown period without querying", async () => {
    const result = await getUserAnalytics("week" as AnalyticsPeriod);

    expect(result).toEqual({
      success: false,
      error: "Unknown period",
      data: null,
    });
    expect(mockPrisma.user.count).not.toHaveBeenCalled();
  });

  it("returns a stable message when the caller is not staff", async () => {
    mockRequireAdmin.mockRejectedValue(new Error("Forbidden"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    const result = await getUserAnalytics("day");

    expect(result).toEqual({
      success: false,
      error: "Couldn't load this report. Try again.",
      data: null,
    });
  });
});
