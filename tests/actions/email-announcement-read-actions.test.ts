/**
 * @jest-environment node
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { countAudience, unmatchedAddresses } from "@/lib/email/audience";
import {
  getAnnouncement,
  getAnnouncements,
  getAudienceReach,
} from "@/actions/admin/email-announcement-read-actions";
import { spec } from "../helpers/audience";

jest.mock("@/lib/auth/admin-auth", () => ({
  requireAdmin: jest.fn(),
  requireAdminOrManager: jest.fn(),
}));
jest.mock("@/lib/email/audience", () => ({
  countAudience: jest.fn(),
  unmatchedAddresses: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    emailAnnouncement: { findMany: jest.fn(), findUnique: jest.fn() },
  },
}));

const db = prisma as unknown as {
  emailAnnouncement: Record<"findMany" | "findUnique", jest.Mock>;
};
const mockManager = requireAdminOrManager as jest.Mock;
const mockCount = countAudience as jest.Mock;
const ID = "6f1c2a7e-1b2c-4d3e-8f9a-0b1c2d3e4f5a";

beforeEach(() => {
  mockManager.mockResolvedValue({ id: "admin-1" });
  mockCount.mockResolvedValue(25);
  (unmatchedAddresses as jest.Mock).mockResolvedValue([]);
});

describe("access", () => {
  it("returns the real auth error for anyone not allowed", async () => {
    mockManager.mockRejectedValue(new Error("Not authenticated"));
    for (const result of await Promise.all([
      getAnnouncements(),
      getAudienceReach(spec()),
      getAnnouncement(ID),
    ])) {
      expect(result).toEqual({ success: false, error: "Not authenticated" });
    }
  });

  it("hides database details behind a stable message", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    db.emailAnnouncement.findMany.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("column x does not exist", {
        code: "P2022",
        clientVersion: "test",
      }),
    );
    expect(await getAnnouncements()).toEqual({
      success: false,
      error: "Could not complete that. Please try again.",
    });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("getAudienceReach", () => {
  it("counts the full audience, filters and exclusions included", async () => {
    const audience = spec({
      base: "donors",
      filters: { location: "Lagos", minTotalDonated: 50000 },
      excludeGroups: ["campaign_owners"],
    });
    expect(await getAudienceReach(audience)).toEqual({
      success: true,
      data: { count: 25, max: 10_000, unmatched: [] },
    });
    expect(mockCount).toHaveBeenCalledWith(audience);
  });

  it("reports addresses in a specific-people list that will not receive it", async () => {
    (unmatchedAddresses as jest.Mock).mockResolvedValue(["ghost@x.com"]);
    const audience = spec({
      base: "specific_people",
      includeEmails: ["amaka@x.com", "ghost@x.com"],
    });
    expect(await getAudienceReach(audience)).toEqual({
      success: true,
      data: { count: 25, max: 10_000, unmatched: ["ghost@x.com"] },
    });
    expect(unmatchedAddresses).toHaveBeenCalledWith(audience);
  });

  it("rejects an invalid audience before querying", async () => {
    const result = await getAudienceReach(
      spec({ filters: { joinedFrom: "2026-05-01", joinedTo: "2026-01-01" } }),
    );
    expect(result).toEqual({
      success: false,
      error: "End date must be on or after the start date",
    });
    expect(mockCount).not.toHaveBeenCalled();
  });
});

describe("getAnnouncements", () => {
  it("returns the latest first, with dates as strings", async () => {
    const at = new Date("2026-11-20T10:00:00Z");
    db.emailAnnouncement.findMany.mockResolvedValue([
      {
        id: "a1",
        title: "T",
        audience: "donors",
        audience_spec: spec({ base: "donors", filters: { location: "Lagos" } }),
        status: "sent",
        scheduled_at: at,
        completed_at: at,
        recipient_count: 10,
        sent_count: 9,
        failed_count: 1,
        failure_reason: null,
      },
      {
        id: "a2",
        title: "U",
        audience: "all_users",
        audience_spec: null,
        status: "scheduled",
        scheduled_at: at,
        completed_at: null,
        recipient_count: 5,
        sent_count: 0,
        failed_count: 0,
        failure_reason: null,
      },
    ]);
    const result = await getAnnouncements();
    if (!result.success) throw new Error("expected success");
    expect(db.emailAnnouncement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { created_at: "desc" }, take: 50 }),
    );
    expect(result.data[0]).toEqual({
      id: "a1",
      title: "T",
      audience: "donors",
      audienceSpec: spec({ base: "donors", filters: { location: "Lagos" } }),
      status: "sent",
      scheduledAt: at.toISOString(),
      completedAt: at.toISOString(),
      recipientCount: 10,
      sentCount: 9,
      failedCount: 1,
      failureReason: null,
    });
    expect(result.data[1].completedAt).toBeNull();
    expect(result.data[1].audienceSpec).toEqual(spec({ base: "all_users" }));
    expect(result.data[0].audienceSpec).toEqual(
      spec({ base: "donors", filters: { location: "Lagos" } }),
    );
  });
});

describe("getAnnouncement", () => {
  it("turns an old row without blocks into blocks for editing", async () => {
    db.emailAnnouncement.findUnique.mockResolvedValue({
      id: ID,
      audience: "donors",
      audience_spec: null,
      title: "Old",
      message: "Body",
      link_path: "/wallet",
      blocks: null,
      status: "scheduled",
      scheduled_at: new Date("2026-12-24T09:00:00Z"),
    });
    const result = await getAnnouncement(ID);
    if (!result.success) throw new Error("expected success");
    expect(result.data.audience).toEqual(spec({ base: "donors" }));
    expect(result.data.blocks.map((b: { type: string }) => b.type)).toEqual([
      "heading",
      "paragraph",
      "paragraph",
      "button",
    ]);
  });
});
