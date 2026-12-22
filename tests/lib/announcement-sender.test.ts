/**
 * @jest-environment node
 */
import { prisma } from "@/lib/prisma";
import { spec } from "../helpers/audience";
import { sendMail } from "@/services/mail";
import { countAudience, getRecipientBatch } from "@/lib/email/audience";
import { loadMergeTagValues } from "@/lib/email/merge-tag-data";
import { announcementContext } from "@/lib/email/announcement-mail";
import { announcementBlocks } from "@/lib/email/announcement-rows";
import {
  processDueAnnouncements,
  sendAnnouncement,
} from "@/lib/email/announcement-sender";

jest.mock("@/lib/notifications/web-push-events", () => ({
  recordWebEvent: jest.fn().mockResolvedValue(undefined),
  recordCampaignFunding: jest.fn().mockResolvedValue(undefined),
  recordWishlistFunding: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: jest.fn(async (callback) =>
      callback(require("@/lib/prisma").prisma),
    ),
    emailAnnouncement: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));
jest.mock("@/services/mail", () => ({ sendMail: jest.fn() }));
jest.mock("@/lib/email/audience", () => ({
  countAudience: jest.fn(),
  getRecipientBatch: jest.fn(),
}));
jest.mock("@/lib/email/merge-tag-data", () => ({
  loadMergeTagValues: jest.fn(),
}));

process.env.UNSUBSCRIBE_SECRET = "test-secret";

const announcements = (
  prisma as unknown as {
    emailAnnouncement: Record<
      "findUnique" | "findMany" | "update" | "updateMany",
      jest.Mock
    >;
  }
).emailAnnouncement;
const mockSendMail = sendMail as jest.Mock;
const mockCount = countAudience as jest.Mock;
const mockBatch = getRecipientBatch as jest.Mock;
const mockValues = loadMergeTagValues as jest.Mock;

const blocks = [
  { id: "h", type: "heading", text: "Update" },
  {
    id: "p",
    type: "paragraph",
    text: "Hi {first_name},\nYou gave {total_donated}.",
  },
  { id: "b", type: "button", label: "Open", url: "/dashboard/causes" },
];

const row = (overrides = {}) => ({
  id: "a1",
  title: "News for {first_name}",
  message: "plain",
  blocks,
  audience: "campaign_owners",
  link_path: null,
  status: "sending",
  recipient_count: 3,
  sent_count: 0,
  failed_count: 0,
  last_user_id: null,
  ...overrides,
});

const user = (id: string, email: string | null = `${id}@x.com`) => ({
  id,
  email,
  firstName: id.toUpperCase(),
  lastName: null,
  displayName: null,
  fullName: null,
});

const updates = () =>
  announcements.update.mock.calls.map(
    ([arg]) => arg.data as Record<string, unknown>,
  );

beforeEach(() => {
  mockSendMail.mockResolvedValue({ success: true });
  announcements.update.mockResolvedValue({});
  mockCount.mockResolvedValue(3);
  mockValues.mockImplementation(
    async (users: { id: string }[]) =>
      new Map(
        users.map((u) => [
          u.id,
          { first_name: u.id.toUpperCase(), total_donated: "₦5,000.00" },
        ]),
      ),
  );
});

describe("announcementContext / announcementBlocks", () => {
  it("fills merge tags in the subject and blocks and links unsubscribe", () => {
    const ctx = announcementContext(
      { title: "Hi {first_name}", blocks: blocks as never },
      { first_name: "Ada", total_donated: "₦10.00" },
      "user-1",
    );
    expect(ctx.title).toBe("Hi Ada");
    expect(ctx.blocks[1]).toEqual({
      lines: ["Hi Ada,", "You gave ₦10.00."],
    });
    expect(ctx.blocks[2]).toEqual({
      button: {
        label: "Open",
        url: expect.stringMatching(/\/dashboard\/causes$/),
      },
    });
    expect(ctx.unsubscribeUrl).toMatch(/\/api\/mail\/unsubscribe\?u=user-1&t=/);
  });

  it("rebuilds old rows without blocks from their message and link", () => {
    expect(
      announcementBlocks({
        title: "Old",
        message: "one\n\ntwo",
        link_path: "/wallet",
        blocks: null,
      }).map((block) => block.type),
    ).toEqual(["heading", "paragraph", "paragraph", "paragraph", "button"]);
  });
});

describe("sendAnnouncement", () => {
  it("sends to everyone batch by batch and marks it sent", async () => {
    announcements.findUnique.mockResolvedValue(row());
    mockBatch
      .mockResolvedValueOnce([user("u1"), user("u2")])
      .mockResolvedValueOnce([user("u3")])
      .mockResolvedValueOnce([]);

    await sendAnnouncement("a1");

    expect(mockSendMail).toHaveBeenCalledTimes(3);
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "u1@x.com",
        subject: "News for U1",
        templateName: "announcement",
        text: expect.stringContaining("You gave ₦5,000.00."),
        mailHeaders: expect.objectContaining({
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }),
      }),
    );
    expect(updates()).toEqual([
      { recipient_count: 3 },
      { sent_count: 2, failed_count: 0, last_user_id: "u2" },
      { sent_count: 3, failed_count: 0, last_user_id: "u3" },
      expect.objectContaining({ status: "sent" }),
    ]);
    expect(mockBatch).toHaveBeenNthCalledWith(
      1,
      spec({ base: "campaign_owners" }),
      null,
      100,
    );
    expect(mockBatch).toHaveBeenNthCalledWith(
      2,
      spec({ base: "campaign_owners" }),
      "u2",
      100,
    );
  });

  it("personalises each email and only loads the tags it uses", async () => {
    announcements.findUnique.mockResolvedValue(row());
    mockBatch.mockResolvedValueOnce([user("u1")]).mockResolvedValueOnce([]);
    await sendAnnouncement("a1");
    expect(mockSendMail.mock.calls[0][0].context.blocks[1].lines[0]).toBe(
      "Hi U1,",
    );
    expect(mockValues.mock.calls[0][1]).toEqual(
      new Set(["first_name", "total_donated"]),
    );
  });

  it("refuses to start when the audience is over the limit", async () => {
    announcements.findUnique.mockResolvedValue(row());
    mockCount.mockResolvedValue(10_001);
    await sendAnnouncement("a1");
    expect(mockBatch).not.toHaveBeenCalled();
    expect(updates()[0]).toMatchObject({
      status: "failed",
      failure_reason: expect.stringMatching(/over the limit of 10,000/),
    });
  });

  it("counts failures and still finishes as sent when some went out", async () => {
    announcements.findUnique.mockResolvedValue(row());
    mockSendMail
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false });
    mockBatch
      .mockResolvedValueOnce([user("u1"), user("u2")])
      .mockResolvedValueOnce([]);

    await sendAnnouncement("a1");

    expect(updates()[1]).toMatchObject({ sent_count: 1, failed_count: 1 });
    expect(updates().at(-1)).toMatchObject({ status: "sent" });
  });

  it("marks it failed when every email failed", async () => {
    announcements.findUnique.mockResolvedValue(row());
    mockSendMail.mockResolvedValue({ success: false });
    mockBatch.mockResolvedValueOnce([user("u1")]).mockResolvedValueOnce([]);
    await sendAnnouncement("a1");
    expect(updates().at(-1)).toMatchObject({
      status: "failed",
      failure_reason: expect.any(String),
    });
  });

  it("counts a user with no email as failed instead of crashing", async () => {
    announcements.findUnique.mockResolvedValue(row());
    mockBatch
      .mockResolvedValueOnce([user("u1", null)])
      .mockResolvedValueOnce([]);
    await sendAnnouncement("a1");
    expect(mockSendMail).not.toHaveBeenCalled();
    expect(updates()[1]).toMatchObject({ sent_count: 0, failed_count: 1 });
  });

  it("resumes from the saved cursor and keeps earlier counts", async () => {
    announcements.findUnique.mockResolvedValue(
      row({ last_user_id: "u2", sent_count: 2, failed_count: 1 }),
    );
    mockBatch.mockResolvedValueOnce([user("u3")]).mockResolvedValueOnce([]);

    await sendAnnouncement("a1");

    expect(mockBatch).toHaveBeenNthCalledWith(
      1,
      spec({ base: "campaign_owners" }),
      "u2",
      100,
    );
    expect(updates()[0]).toEqual({
      sent_count: 3,
      failed_count: 1,
      last_user_id: "u3",
    });
  });

  it("sends to the saved filters and exclusions, not just the base group", async () => {
    const audience = spec({
      base: "donors",
      filters: { location: "Lagos", minTotalDonated: 50000 },
      excludeGroups: ["campaign_owners"],
      excludeEmails: ["a@b.com"],
    });
    announcements.findUnique.mockResolvedValue(
      row({ audience: "donors", audience_spec: audience }),
    );
    mockBatch.mockResolvedValue([]);
    await sendAnnouncement("a1");
    expect(mockCount).toHaveBeenCalledWith(audience);
    expect(mockBatch).toHaveBeenCalledWith(audience, null, 100);
  });

  it("fills in fields an older stored audience lacks", async () => {
    const { includeEmails: _omit, ...older } = spec({ base: "donors" });
    announcements.findUnique.mockResolvedValue(
      row({ audience: "donors", audience_spec: older }),
    );
    mockBatch.mockResolvedValue([]);
    await sendAnnouncement("a1");
    expect(mockBatch).toHaveBeenCalledWith(
      spec({ base: "donors", includeEmails: [] }),
      null,
      100,
    );
  });

  it("recounts the audience when a run starts", async () => {
    announcements.findUnique.mockResolvedValue(row({ recipient_count: 0 }));
    mockCount.mockResolvedValue(7);
    mockBatch.mockResolvedValue([]);
    await sendAnnouncement("a1");
    expect(updates()[0]).toEqual({ recipient_count: 7 });
  });

  it("marks it failed and keeps going if the run throws", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    announcements.findUnique.mockResolvedValue(row());
    mockBatch.mockRejectedValue(new Error("db down"));
    await sendAnnouncement("a1");
    expect(updates().at(-1)).toMatchObject({ status: "failed" });
    error.mockRestore();
  });

  it("does nothing for an unknown id", async () => {
    announcements.findUnique.mockResolvedValue(null);
    await sendAnnouncement("nope");
    expect(mockBatch).not.toHaveBeenCalled();
    expect(announcements.update).not.toHaveBeenCalled();
  });

  it("sends in groups of five at most", async () => {
    announcements.findUnique.mockResolvedValue(row());
    let running = 0;
    let peak = 0;
    mockSendMail.mockImplementation(async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      return { success: true };
    });
    mockBatch
      .mockResolvedValueOnce(
        Array.from({ length: 12 }, (_, i) => user(`u${i}`)),
      )
      .mockResolvedValueOnce([]);
    await sendAnnouncement("a1");
    expect(mockSendMail).toHaveBeenCalledTimes(12);
    expect(peak).toBe(5);
  });
});

describe("processDueAnnouncements", () => {
  const now = new Date("2026-11-20T12:00:00Z");

  it("looks for due scheduled rows and for stuck sending rows", async () => {
    announcements.findMany.mockResolvedValue([]);
    await processDueAnnouncements(now);
    const { where } = announcements.findMany.mock.calls[0][0];
    expect(where.OR).toEqual([
      { status: "scheduled", scheduled_at: { lte: now } },
      {
        status: "sending",
        updated_at: { lt: new Date("2026-11-20T11:50:00Z") },
      },
    ]);
  });

  it("claims a scheduled row, then sends it", async () => {
    announcements.findMany.mockResolvedValue([
      { id: "a1", status: "scheduled", updated_at: now },
    ]);
    announcements.updateMany.mockResolvedValue({ count: 1 });
    announcements.findUnique.mockResolvedValue(row());
    mockBatch.mockResolvedValue([]);

    expect(await processDueAnnouncements(now)).toEqual({ processed: 1 });
    expect(announcements.updateMany).toHaveBeenCalledWith({
      where: { id: "a1", status: "scheduled" },
      data: { status: "sending", started_at: now },
    });
  });

  it("skips a row another caller claimed first", async () => {
    announcements.findMany.mockResolvedValue([
      { id: "a1", status: "scheduled", updated_at: now },
    ]);
    announcements.updateMany.mockResolvedValue({ count: 0 });

    expect(await processDueAnnouncements(now)).toEqual({ processed: 0 });
    expect(announcements.findUnique).not.toHaveBeenCalled();
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it("reclaims a crashed run only if nobody touched it since it was read", async () => {
    const stale = new Date("2026-11-20T11:00:00Z");
    announcements.findMany.mockResolvedValue([
      { id: "a1", status: "sending", updated_at: stale },
    ]);
    announcements.updateMany.mockResolvedValue({ count: 1 });
    announcements.findUnique.mockResolvedValue(row({ last_user_id: "u2" }));
    mockBatch.mockResolvedValue([]);

    await processDueAnnouncements(now);

    expect(announcements.updateMany).toHaveBeenCalledWith({
      where: { id: "a1", status: "sending", updated_at: stale },
      data: { status: "sending" },
    });
    expect(mockBatch).toHaveBeenCalledWith(
      spec({ base: "campaign_owners" }),
      "u2",
      100,
    );
  });

  it("does nothing when nothing is due", async () => {
    announcements.findMany.mockResolvedValue([]);
    expect(await processDueAnnouncements(now)).toEqual({ processed: 0 });
    expect(announcements.updateMany).not.toHaveBeenCalled();
  });
});
