/**
 * @jest-environment node
 */
import { AsyncLocalStorage } from "node:async_hooks";

const mockCacheScope = new AsyncLocalStorage<boolean>();

jest.mock("next/cache", () => ({
  unstable_cache:
    (load: (...args: unknown[]) => unknown) =>
    (...args: unknown[]) =>
      mockCacheScope.run(true, () => load(...args)),
}));
jest.mock("@/lib/auth/admin-auth", () => ({
  requireAdminOrManager: jest.fn(async () => {
    if (mockCacheScope.getStore()) {
      throw new Error("headers called inside unstable_cache");
    }
  }),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findMany: jest.fn().mockResolvedValue([]) },
    donation: { findMany: jest.fn().mockResolvedValue([]) },
    crypto_donations: { findMany: jest.fn().mockResolvedValue([]) },
    admin_audit_entries: { count: jest.fn().mockResolvedValue(0) },
    campaign_funnel_events: { findFirst: jest.fn(), create: jest.fn() },
  },
}));

import { getCampaignOverview } from "@/actions/admin/campaign-analytics-actions";
import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { prisma } from "@/lib/prisma";
import { reportingWindow } from "@/lib/campaign-analytics/period";
import { recordPaymentOutcome } from "@/lib/campaign-analytics/funnel-server";
import { failureReason, worstSteps } from "@/lib/campaign-analytics/funnel";
import type { SegmentRow } from "@/types/campaign-analytics-types";

const mockPrisma = prisma as any;

describe("getCampaignOverview", () => {
  it("loads the overview and risk count with authentication outside the cache", async () => {
    await expect(getCampaignOverview("month")).resolves.toMatchObject({
      success: true,
      data: { highRiskCount: 0 },
    });
  });

  it("rejects unauthorized requests before reading campaign data", async () => {
    jest.clearAllMocks();
    jest
      .mocked(requireAdminOrManager)
      .mockRejectedValueOnce(new Error("Admin access required"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(getCampaignOverview("month")).resolves.toMatchObject({
        success: false,
        data: null,
      });
      expect(prisma.cause.findMany).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});

describe("reportingWindow", () => {
  const now = new Date("2026-11-15T09:00:00Z");

  it("compares today with the same hours yesterday", () => {
    const w = reportingWindow("day", now);
    expect(w.from.toISOString()).toBe("2026-11-14T23:00:00.000Z");
    expect(w.previousFrom.toISOString()).toBe("2026-11-13T23:00:00.000Z");
    expect(w.previousTo.toISOString()).toBe("2026-11-14T09:00:00.000Z");
    expect(w.days).toBe(1);
  });

  it("compares month to date with the same span last month", () => {
    const w = reportingWindow("month", now);
    expect(w.from.toISOString()).toBe("2026-10-31T23:00:00.000Z");
    expect(w.previousFrom.toISOString()).toBe("2026-09-30T23:00:00.000Z");
    expect(w.previousTo.toISOString()).toBe("2026-10-15T09:00:00.000Z");
    expect(w.days).toBe(15);
    expect(w.label).toBe("November");
  });

  it("caps the previous window at the start of the current one", () => {
    const w = reportingWindow("month", new Date("2026-03-31T12:00:00Z"));
    expect(w.previousTo.getTime()).toBeLessThanOrEqual(w.from.getTime());
  });
});

describe("failureReason", () => {
  it.each([
    [{ status: "failed", channel: "card" }, "card_declined"],
    [{ status: "abandoned", channel: "card" }, "abandoned"],
    [{ status: "abandoned", channel: "bank_transfer" }, "transfer_incomplete"],
    [
      { status: "failed", gateway_response: "Transaction timed out" },
      "timeout",
    ],
  ])("%o → %s", (data, reason) => {
    expect(failureReason(data)).toBe(reason);
  });
});

describe("worstSteps", () => {
  const row = (overrides: Partial<SegmentRow>): SegmentRow => ({
    device: "desktop",
    big_gift: false,
    first_time: false,
    no_photo: false,
    view: 100,
    give: 50,
    amount: 40,
    payment: 30,
    paid: 20,
    ...overrides,
  });

  it("reports the step where a segment converts worst vs everyone", () => {
    const [android] = worstSteps([
      row({}),
      row({
        device: "android",
        view: 100,
        give: 10,
        amount: 8,
        payment: 6,
        paid: 4,
      }),
    ]);
    expect(android.segment).toBe("Mobile web, Android");
    expect(android.step).toBe("give");
    expect(android.dropVsAverage).toBeLessThan(0);
  });

  it("skips segments that do as well as average", () => {
    expect(worstSteps([row({})])).toEqual([]);
  });
});

describe("recordPaymentOutcome", () => {
  beforeEach(() => jest.clearAllMocks());

  it("ignores payments the web funnel didn't start", async () => {
    mockPrisma.campaign_funnel_events.findFirst.mockResolvedValue(null);
    await recordPaymentOutcome("ref_1", { status: "success" });
    expect(mockPrisma.campaign_funnel_events.create).not.toHaveBeenCalled();
  });

  it("records a failed step with its reason on the started session", async () => {
    mockPrisma.campaign_funnel_events.findFirst.mockResolvedValue({
      cause_id: "c1",
      session_id: "s1",
      device: "android",
      amount: 5000,
      user_id: null,
      first_time: null,
    });
    await recordPaymentOutcome("ref_1", { status: "failed", channel: "card" });
    expect(mockPrisma.campaign_funnel_events.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        cause_id: "c1",
        session_id: "s1",
        step: "failed",
        reason: "card_declined",
      }),
    });
  });
});
