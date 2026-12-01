/**
 * @jest-environment node
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAdminOrManager } from "@/lib/auth/admin-auth";
import { sendMail } from "@/services/mail";
import { countAudience } from "@/lib/email/audience";
import { processDueAnnouncements } from "@/lib/email/announcement-sender";
import { after } from "next/server";
import { loadMergeTagValues } from "@/lib/email/merge-tag-data";
import {
  cancelAnnouncement,
  createAnnouncement,
  getAnnouncement,
  getAnnouncements,
  getAudienceReach,
  updateAnnouncement,
} from "@/actions/admin/email-announcement-actions";

jest.mock("next/server", () => ({ after: jest.fn() }));
jest.mock("@/lib/auth/admin-auth", () => ({
  requireAdmin: jest.fn(),
  requireAdminOrManager: jest.fn(),
}));
jest.mock("@/services/mail", () => ({ sendMail: jest.fn() }));
jest.mock("@/lib/email/audience", () => ({ countAudience: jest.fn() }));
jest.mock("@/lib/email/announcement-sender", () => ({
  processDueAnnouncements: jest.fn(),
}));
jest.mock("@/lib/email/merge-tag-data", () => ({
  loadMergeTagValues: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    emailAnnouncement: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    user: { findUnique: jest.fn() },
    logs: { create: jest.fn() },
  },
}));

process.env.UNSUBSCRIBE_SECRET = "test-secret";

const db = prisma as unknown as {
  emailAnnouncement: Record<
    "create" | "findMany" | "findUnique" | "updateMany",
    jest.Mock
  >;
  user: { findUnique: jest.Mock };
  logs: { create: jest.Mock };
};
const ID = "6f1c2a7e-1b2c-4d3e-8f9a-0b1c2d3e4f5a";
const mockAdmin = requireAdmin as jest.Mock;
const mockManager = requireAdminOrManager as jest.Mock;
const mockSendMail = sendMail as jest.Mock;
const mockCount = countAudience as jest.Mock;
const mockAfter = after as jest.Mock;

const admin = { id: "admin-1", email: "admin@refreeg.com", name: "Kemi" };

const blocks = [
  { id: "p", type: "paragraph" as const, text: "Hi {first_name}" },
  { id: "b", type: "button" as const, label: "Go", url: "/wallet" },
];

const input = {
  audience: "all_users" as const,
  title: "Hello",
  blocks,
  sendAt: "",
};

beforeEach(() => {
  mockAdmin.mockResolvedValue(admin);
  mockManager.mockResolvedValue(admin);
  mockCount.mockResolvedValue(25);
  db.emailAnnouncement.create.mockResolvedValue({ id: "ann-1" });
  db.user.findUnique.mockResolvedValue({
    id: "admin-1",
    email: "admin@refreeg.com",
    firstName: "Kemi",
    lastName: null,
    displayName: null,
    fullName: null,
  });
  (loadMergeTagValues as jest.Mock).mockResolvedValue(
    new Map([["admin-1", { first_name: "Kemi" }]]),
  );
});

describe("access", () => {
  it("lets a manager read but only an admin change announcements", async () => {
    mockAdmin.mockRejectedValue(new Error("Admin access required"));
    expect(await createAnnouncement(input)).toEqual({
      success: false,
      error: "Admin access required",
    });
    expect(db.emailAnnouncement.create).not.toHaveBeenCalled();
  });

  it("returns the real auth error for anyone else", async () => {
    mockManager.mockRejectedValue(new Error("Not authenticated"));
    for (const result of await Promise.all([
      getAnnouncements(),
      getAudienceReach("all_users"),
    ])) {
      expect(result).toEqual({ success: false, error: "Not authenticated" });
    }
    expect(mockSendMail).not.toHaveBeenCalled();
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
  it("returns the count for a known audience", async () => {
    expect(await getAudienceReach("donors")).toEqual({
      success: true,
      data: { count: 25, max: 10_000 },
    });
    expect(mockCount).toHaveBeenCalledWith("donors");
  });

  it("rejects an unknown audience before querying", async () => {
    expect(await getAudienceReach("nobody")).toEqual({
      success: false,
      error: "Unknown audience",
    });
    expect(mockCount).not.toHaveBeenCalled();
  });
});

describe("createAnnouncement", () => {
  it("queues a send-now announcement and starts it right away", async () => {
    expect(await createAnnouncement(input)).toEqual({
      success: true,
      data: { id: "ann-1" },
    });
    const { data } = db.emailAnnouncement.create.mock.calls[0][0];
    expect(data).toMatchObject({
      title: "Hello",
      audience: "all_users",
      blocks,
      message: expect.stringContaining("Go: "),
      recipient_count: 25,
      created_by: "admin-1",
    });
    expect(Math.abs(data.scheduled_at.getTime() - Date.now())).toBeLessThan(
      5000,
    );
    expect(mockAfter).toHaveBeenCalledTimes(1);
    mockAfter.mock.calls[0][0]();
    expect(processDueAnnouncements).toHaveBeenCalled();
  });

  it("schedules a future one without starting it", async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    await createAnnouncement({ ...input, sendAt: at, sendLater: true });
    const { data } = db.emailAnnouncement.create.mock.calls[0][0];
    expect(data.scheduled_at.toISOString()).toBe(at);
    expect(mockAfter).not.toHaveBeenCalled();
  });

  it("refuses an audience over the per-send limit", async () => {
    mockCount.mockResolvedValue(10_001);
    const result = await createAnnouncement(input);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/over the limit of 10,000/);
    expect(db.emailAnnouncement.create).not.toHaveBeenCalled();
  });

  it("logs who created it", async () => {
    await createAnnouncement(input);
    expect(db.logs.create).toHaveBeenCalledWith({
      data: { action: "email-announcement:ann-1", admin_id: "admin-1" },
    });
  });

  it.each([
    ["an empty subject", { title: " " }, "Add a subject"],
    ["no text blocks", { blocks: [blocks[1]] }, "Add some text"],
    [
      "a javascript link",
      { blocks: [blocks[0], { ...blocks[1], url: "javascript:alert(1)" }] },
      "Use a link starting with https:// or /",
    ],
    [
      "a past time",
      { sendAt: new Date(Date.now() - 60_000).toISOString() },
      "Pick a time in the future",
    ],
    ["Schedule without a time", { sendLater: true }, "Pick a time to send"],
  ])("rejects %s on the server too", async (_name, patch, message) => {
    expect(await createAnnouncement({ ...input, ...patch })).toEqual({
      success: false,
      error: message,
    });
    expect(db.emailAnnouncement.create).not.toHaveBeenCalled();
    expect(mockAfter).not.toHaveBeenCalled();
  });

  it("reports a database failure", async () => {
    db.emailAnnouncement.create.mockRejectedValue(new Error("db down"));
    expect(await createAnnouncement(input)).toEqual({
      success: false,
      error: "db down",
    });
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
      status: "sent",
      scheduledAt: at.toISOString(),
      completedAt: at.toISOString(),
      recipientCount: 10,
      sentCount: 9,
      failedCount: 1,
      failureReason: null,
    });
    expect(result.data[1].completedAt).toBeNull();
  });
});

describe("updateAnnouncement / cancelAnnouncement", () => {
  it("edits only while still scheduled", async () => {
    db.emailAnnouncement.updateMany.mockResolvedValue({ count: 1 });
    expect(await updateAnnouncement(ID, input)).toEqual({
      success: true,
      data: { id: ID },
    });
    expect(db.emailAnnouncement.updateMany.mock.calls[0][0].where).toEqual({
      id: ID,
      status: "scheduled",
    });
  });

  it("loses safely when the poller already started sending", async () => {
    db.emailAnnouncement.updateMany.mockResolvedValue({ count: 0 });
    const edit = await updateAnnouncement(ID, input);
    const cancel = await cancelAnnouncement(ID);
    for (const result of [edit, cancel]) {
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/already started sending or was cancelled/);
    }
    expect(db.logs.create).not.toHaveBeenCalled();
  });

  it("cancels a scheduled one and logs it", async () => {
    db.emailAnnouncement.updateMany.mockResolvedValue({ count: 1 });
    expect(await cancelAnnouncement(ID)).toEqual({ success: true });
    expect(db.emailAnnouncement.updateMany).toHaveBeenCalledWith({
      where: { id: ID, status: "scheduled" },
      data: { status: "cancelled", completed_at: expect.any(Date) },
    });
    expect(db.logs.create).toHaveBeenCalledWith({
      data: { action: `email-announcement-cancel:${ID}`, admin_id: "admin-1" },
    });
  });

  it("needs an admin and a real id", async () => {
    expect(await cancelAnnouncement("not-an-id")).toEqual({
      success: false,
      error: "Unknown announcement",
    });
    mockAdmin.mockRejectedValue(new Error("Admin access required"));
    expect((await cancelAnnouncement(ID)).error).toBe("Admin access required");
    expect(db.emailAnnouncement.updateMany).not.toHaveBeenCalled();
  });
});

describe("getAnnouncement", () => {
  it("turns an old row without blocks into blocks for editing", async () => {
    db.emailAnnouncement.findUnique.mockResolvedValue({
      id: ID,
      audience: "donors",
      title: "Old",
      message: "Body",
      link_path: "/wallet",
      blocks: null,
      status: "scheduled",
      scheduled_at: new Date("2026-12-24T09:00:00Z"),
    });
    const result = await getAnnouncement(ID);
    if (!result.success) throw new Error("expected success");
    expect(result.data.blocks.map((b: { type: string }) => b.type)).toEqual([
      "heading",
      "paragraph",
      "paragraph",
      "button",
    ]);
  });
});
