import { Prisma } from "@prisma/client";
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

jest.mock("@/lib/campaign-analytics/fraud-risk", () => ({
  getFraudRiskData: jest.fn(async () => ({
    rows: [],
    scored: 0,
    confirmedThisMonth: 0,
  })),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: jest.fn().mockResolvedValue([]),
    cause: { findMany: jest.fn().mockResolvedValue([]) },
    admin_audit_entries: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    campaign_funnel_events: { findFirst: jest.fn(), create: jest.fn() },
  },
}));

import {
  getCampaignDropOff,
  getCampaignOverview,
  getFundingVelocity,
} from "@/actions/admin/campaign-analytics-actions";
import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { prisma } from "@/lib/prisma";
import { reportingWindow } from "@/lib/campaign-analytics/period";
import { recordPaymentOutcome } from "@/lib/campaign-analytics/funnel-server";
import { failureReason, worstSteps } from "@/lib/campaign-analytics/funnel";
import {
  liveDaysIn,
  forecastFor,
  perDayIn,
} from "@/lib/campaign-analytics/velocity";
import { countConfirmedFraud } from "@/lib/campaign-analytics/risk-levels";
import {
  formatCount,
  formatNairaCompact,
} from "@/lib/campaign-analytics/format";
import type { SegmentRow } from "@/types/campaign-analytics-types";

const mockPrisma = prisma as unknown as {
  $queryRaw: jest.Mock;
  cause: { findMany: jest.Mock };
  campaign_funnel_events: {
    findFirst: jest.Mock;
    create: jest.Mock;
  };
};

const owner = {
  displayName: null,
  fullName: null,
  firstName: null,
  lastName: null,
  email: null,
};

const liveQuery = {
  search: "",
  category: "all",
  forecast: "all",
  state: "live",
  page: 0,
} as const;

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

  describe("success rate", () => {
    beforeEach(() => {
      jest.clearAllMocks();
      jest.useFakeTimers().setSystemTime(new Date("2026-11-15T09:00:00Z"));
    });
    afterEach(() => jest.useRealTimers());

    it("judges success at the end date, not the present raised total", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([
        {
          id: "c1",
          goal: 1000,
          createdAt: new Date("2026-10-01T00:00:00Z"),
          start_date: new Date("2026-10-01T00:00:00Z"),
          end_date: new Date("2026-11-10T00:00:00Z"),
        },
      ]);
      // Window totals and launch-day totals come first, then lifetime results.
      mockPrisma.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: "c1",
            raised_by_end: 900,
            reached_at: new Date("2026-11-12T00:00:00Z"),
          },
        ]);

      const result = await getCampaignOverview("month");
      expect(result.success).toBe(true);
      expect(result.data?.successRate.value).toBe(0);
      expect(result.data?.successRate.previous).toBe(null);
      expect(result.data?.daysToGoal.value).toBe(42);
    });

    it("returns null when no campaign ended in the period", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([
        {
          id: "c1",
          goal: 1000,
          createdAt: new Date("2026-11-01T00:00:00Z"),
          start_date: new Date("2026-11-01T00:00:00Z"),
          end_date: null,
        },
      ]);
      const result = await getCampaignOverview("month");
      expect(result.data?.successRate.value).toBe(null);
    });
  });
});

describe("getFundingVelocity", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date("2026-11-15T09:00:00Z"));
  });
  afterEach(() => jest.useRealTimers());

  it("divides velocity by live days, not the full reporting window", async () => {
    const launched = new Date("2026-11-13T09:00:00Z");
    mockPrisma.cause.findMany.mockResolvedValue([
      {
        id: "c1",
        title: "Help",
        category: "medical",
        goal: 100000,
        raised: 50000,
        end_date: null,
        compliance_paused: false,
        start_date: launched,
        createdAt: launched,
        user: owner,
      },
    ]);
    mockPrisma.$queryRaw
      .mockResolvedValueOnce([{ id: "c1", current: 50000, previous: 0 }])
      .mockResolvedValueOnce([{ id: "c1", day: 1, total: 50000 }]);

    const result = await getFundingVelocity("month", liveQuery);
    expect(result.success).toBe(true);
    expect(result.data?.rows[0].perDay).toBe(25000);
    expect(result.data?.rows[0].forecast).toBe("open");
    expect(result.data?.rows[0].daily.at(-2)).toBe(50000);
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

describe("liveDaysIn", () => {
  const from = new Date("2026-11-01T00:00:00Z");
  const to = new Date("2026-11-15T00:00:00Z");

  it("counts only days live inside the window for a mid-window launch", () => {
    expect(liveDaysIn(new Date("2026-11-11T00:00:00Z"), null, from, to)).toBe(
      4,
    );
  });

  it("uses the whole window when the campaign launched before it", () => {
    expect(liveDaysIn(new Date("2026-10-01T00:00:00Z"), null, from, to)).toBe(
      14,
    );
  });

  it("caps at the end date when the campaign ended mid-window", () => {
    expect(
      liveDaysIn(
        new Date("2026-10-01T00:00:00Z"),
        new Date("2026-11-06T00:00:00Z"),
        from,
        to,
      ),
    ).toBe(5);
  });

  it("is zero when the campaign launched after the window", () => {
    expect(liveDaysIn(new Date("2026-11-20T00:00:00Z"), null, from, to)).toBe(
      0,
    );
  });

  it("is zero when the campaign ended before the window", () => {
    expect(
      liveDaysIn(
        new Date("2026-09-01T00:00:00Z"),
        new Date("2026-10-15T00:00:00Z"),
        from,
        to,
      ),
    ).toBe(0);
  });
});

describe("forecastFor", () => {
  const base = {
    raised: 100,
    goal: 200,
    daysLeft: 10,
    trailingDaily: 5,
    ageDays: 20,
  };

  it("marks fully funded campaigns as will-hit", () => {
    expect(forecastFor({ ...base, raised: 200, goal: 200 })).toEqual({
      forecast: "will-hit",
      shortBy: 0,
    });
  });

  it("marks campaigns with no end date as open", () => {
    expect(forecastFor({ ...base, daysLeft: null })).toEqual({
      forecast: "open",
      shortBy: 0,
    });
  });

  it("does not call a young campaign with no donations stalled", () => {
    expect(forecastFor({ ...base, trailingDaily: 0, ageDays: 3 })).toEqual({
      forecast: "open",
      shortBy: 0,
    });
  });

  it("calls a mature campaign with no donations stalled", () => {
    expect(forecastFor({ ...base, trailingDaily: 0, ageDays: 20 })).toEqual({
      forecast: "stalled",
      shortBy: 0,
    });
  });

  it("projects a will-hit when the trailing rate covers the gap", () => {
    expect(forecastFor({ ...base, trailingDaily: 15 })).toEqual({
      forecast: "will-hit",
      shortBy: 0,
    });
  });

  it("reports the actual gap for an ended campaign", () => {
    expect(
      forecastFor({ ...base, daysLeft: 0, trailingDaily: 0, ended: true }),
    ).toEqual({ forecast: "short", shortBy: 100 });
  });

  it("projects short with the remaining gap", () => {
    expect(forecastFor(base)).toEqual({ forecast: "short", shortBy: 50 });
  });
});

describe("failureReason", () => {
  it.each([
    [{ status: "failed", channel: "card" }, "unknown"],
    [
      {
        status: "failed",
        channel: "card",
        gateway_response: "Insufficient funds",
      },
      "card_declined",
    ],
    [{ status: "failed", gateway_response: "Card declined" }, "card_declined"],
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

  it("leaves out a gap too small to show", () => {
    const many = (count: number, overrides: Partial<SegmentRow>) =>
      row({ view: count, give: count / 2, ...overrides });
    expect(
      worstSteps([
        many(1000, {}),
        many(1000, { device: "android", give: 499 }),
      ]),
    ).toEqual([]);
  });

  it("skips segments with too few sessions to read", () => {
    const result = worstSteps([
      ...Array.from({ length: 10 }, () => row({})),
      ...Array.from({ length: 3 }, () =>
        row({
          device: "ios",
          view: 1,
          give: 0,
          amount: 0,
          payment: 0,
          paid: 0,
        }),
      ),
    ]);
    expect(
      result.find((r) => r.segment === "Mobile web, iPhone"),
    ).toBeUndefined();
  });
});

describe("getCampaignDropOff", () => {
  const group = (depth: number, visits: number, reason: string | null) => ({
    depth,
    visits,
    reason,
    device: "android",
    big_gift: false,
    first_time: false,
    no_photo: false,
  });

  it("counts a visit at every step up to the furthest it reached", async () => {
    mockPrisma.$queryRaw
      .mockResolvedValueOnce([group(1, 4, null), group(4, 2, "timeout")])
      .mockResolvedValueOnce([group(5, 3, null)]);

    const result = await getCampaignDropOff("month");
    expect(result.data?.steps.map((row) => row.sessions)).toEqual([
      6, 2, 2, 2, 0,
    ]);
    expect(result.data?.steps.map((row) => row.previous)).toEqual([
      3, 3, 3, 3, 3,
    ]);
    expect(result.data?.reasons).toEqual([{ reason: "timeout", sessions: 2 }]);
  });
});

describe("live campaign lists", () => {
  it("leave out deleted campaigns", async () => {
    mockPrisma.cause.findMany.mockResolvedValue([]);
    await getFundingVelocity("month", liveQuery);
    expect(
      mockPrisma.cause.findMany.mock.calls[0][0].where.deleted_at,
    ).toBeNull();
  });
});

describe("countConfirmedFraud", () => {
  const audits = (reasons: (string | null)[]) =>
    reasons.map((reason) => ({ metadata: reason == null ? {} : { reason } }));

  it("counts only fraud reasons, not every takedown", () => {
    expect(
      countConfirmedFraud(
        audits(["fake_documents", "reused_media", "fake_beneficiary"]),
      ),
    ).toBe(3);
  });

  it("excludes non-fraud takedown reasons", () => {
    expect(
      countConfirmedFraud(audits(["funds_misused", "duplicate", "policy"])),
    ).toBe(0);
  });

  it("ignores audits without a recorded reason", () => {
    expect(countConfirmedFraud(audits([null, "fake_documents"]))).toBe(1);
  });
});

describe("formatCount and formatNairaCompact", () => {
  it("uses lowercase k for thousands", () => {
    expect(formatCount(412000)).toBe("412k");
  });

  it("uses uppercase M for millions", () => {
    expect(formatCount(1_200_000)).toBe("1.2M");
  });

  it("uses uppercase B for billions", () => {
    expect(formatCount(1_100_000_000)).toBe("1.1B");
  });

  it("formats naira compactly with the same suffix rules", () => {
    expect(formatNairaCompact(1_200_000)).toBe("₦1.2M");
    expect(formatNairaCompact(182000)).toBe("₦182k");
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
    const started = {
      cause_id: "c1",
      session_id: "s1",
      device: "android",
      amount: 5000,
      user_id: null,
      first_time: null,
    };

    mockPrisma.campaign_funnel_events.findFirst.mockResolvedValueOnce(started);
    await recordPaymentOutcome("ref_1", {
      status: "failed",
      channel: "card",
      gateway_response: "Insufficient funds",
    });
    expect(mockPrisma.campaign_funnel_events.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        cause_id: "c1",
        session_id: "s1",
        step: "failed",
        reason: "card_declined",
      }),
    });
  });

  it("does not record a failure for a pending transaction", async () => {
    mockPrisma.campaign_funnel_events.findFirst.mockResolvedValueOnce({
      cause_id: "c1",
      session_id: "s1",
      device: null,
      amount: 5000,
      user_id: null,
      first_time: null,
    });
    await recordPaymentOutcome("ref_1", { status: "pending" });
    expect(mockPrisma.campaign_funnel_events.create).not.toHaveBeenCalled();
  });

  it("ignores a duplicate outcome rejected by the database", async () => {
    mockPrisma.campaign_funnel_events.findFirst.mockResolvedValueOnce({
      cause_id: "c1",
      session_id: "s1",
    });
    mockPrisma.campaign_funnel_events.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(
        recordPaymentOutcome("ref_1", { status: "success" }),
      ).resolves.toBeUndefined();
      expect(mockPrisma.campaign_funnel_events.findFirst).toHaveBeenCalledTimes(
        1,
      );
      expect(mockPrisma.campaign_funnel_events.create).toHaveBeenCalledTimes(1);
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it.each(["lookup", "create"])(
    "logs a %s failure without blocking payment processing",
    async (operation) => {
      const error = new Error("Analytics database unavailable");
      if (operation === "lookup")
        mockPrisma.campaign_funnel_events.findFirst.mockRejectedValueOnce(
          error,
        );
      else {
        mockPrisma.campaign_funnel_events.findFirst.mockResolvedValueOnce({
          cause_id: "c1",
          session_id: "s1",
        });
        mockPrisma.campaign_funnel_events.create.mockRejectedValueOnce(error);
      }
      const log = jest.spyOn(console, "error").mockImplementation(() => {});
      try {
        await expect(
          recordPaymentOutcome("ref_1", { status: "success" }),
        ).resolves.toBeUndefined();
        expect(log).toHaveBeenCalledWith("Funnel outcome not recorded:", error);
      } finally {
        log.mockRestore();
      }
    },
  );
});

describe("window funding velocity", () => {
  const from = new Date("2026-10-01T00:00:00Z");
  const to = new Date("2026-10-05T00:00:00Z");
  it("uses only live days after launch and before the campaign ends", () => {
    expect(
      perDayIn(
        100,
        new Date("2026-10-02T00:00:00Z"),
        new Date("2026-10-04T00:00:00Z"),
        from,
        to,
        4,
      ),
    ).toBe(50);
  });
  it("returns zero when there are no live days", () => {
    expect(perDayIn(100, to, null, from, to, 4)).toBe(0);
  });
  it("preserves the reporting window fallback for a missing launch date", () => {
    expect(perDayIn(100, null, null, from, to, 4)).toBe(25);
  });
});
