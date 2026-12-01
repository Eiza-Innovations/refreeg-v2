/**
 * @jest-environment node
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAdminOrManager } from "@/lib/auth/admin-auth";
import { sendMail } from "@/services/mail";
import { countAudience } from "@/lib/email/audience";
import { spec } from "../helpers/audience";
import { processDueAnnouncements } from "@/lib/email/announcement-sender";
import { after } from "next/server";
import { loadMergeTagValues } from "@/lib/email/merge-tag-data";
import {
  previewAnnouncement,
  sendTestAnnouncement,
} from "@/actions/admin/email-announcement-preview-actions";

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
  audience: spec(),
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
  it("returns the real auth error for anyone else", async () => {
    mockManager.mockRejectedValue(new Error("Not authenticated"));
    expect(await sendTestAnnouncement(input)).toEqual({
      success: false,
      error: "Not authenticated",
    });
    expect(await previewAnnouncement({ title: "T", blocks })).toEqual({
      success: false,
      error: "Not authenticated",
    });
    expect(mockSendMail).not.toHaveBeenCalled();
  });
});

describe("sendTestAnnouncement", () => {
  it("sends one email to the admin, marked as a test", async () => {
    mockSendMail.mockResolvedValue({ success: true });
    expect(await sendTestAnnouncement(input)).toEqual({
      success: true,
      data: { email: "admin@refreeg.com" },
    });
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "admin@refreeg.com",
        subject: "[Test] Hello",
        templateName: "announcement",
        text: expect.stringContaining("Hi Kemi"),
      }),
    );
    expect(db.emailAnnouncement.create).not.toHaveBeenCalled();
  });

  it("does not need a valid schedule time to test", async () => {
    mockSendMail.mockResolvedValue({ success: true });
    const result = await sendTestAnnouncement({
      ...input,
      sendLater: true,
      sendAt: "",
    });
    expect(result.success).toBe(true);
  });

  it("validates the content first", async () => {
    expect(await sendTestAnnouncement({ ...input, title: "" })).toEqual({
      success: false,
      error: "Add a subject",
    });
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it("says so when the admin has no email", async () => {
    db.user.findUnique.mockResolvedValue({ id: "admin-1", email: null });
    expect(await sendTestAnnouncement(input)).toEqual({
      success: false,
      error: "Your account has no email address",
    });
  });

  it("says so when the mail could not be sent", async () => {
    mockSendMail.mockResolvedValue({ success: false });
    expect(await sendTestAnnouncement(input)).toEqual({
      success: false,
      error: "The test email could not be sent",
    });
  });
});

describe("previewAnnouncement", () => {
  it("renders the real email for the admin", async () => {
    const result = await previewAnnouncement({
      title: "Hi {first_name}",
      blocks,
    });
    if (!result.success) throw new Error(result.error);
    expect(result.data.html).toContain("Hi Kemi");
    expect(result.data.html).toContain(">Go</a");
    expect(result.data.html).toMatch(
      /\/api\/mail\/unsubscribe\?u(=|&#x3D;)admin-1/,
    );
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it("refuses blocks that are not valid instead of guessing", async () => {
    const result = await previewAnnouncement({
      title: "T",
      blocks: [{ id: "b", type: "button", label: "", url: "" }],
    });
    expect(result).toEqual({ success: false, error: "Add button text" });
  });

  it("escapes what admins type", async () => {
    const result = await previewAnnouncement({
      title: "T",
      blocks: [{ id: "p", type: "paragraph", text: "<script>x</script>" }],
    });
    if (!result.success) throw new Error(result.error);
    expect(result.data.html).not.toContain("<script>x");
    expect(result.data.html).toContain("&lt;script&gt;");
  });
});
