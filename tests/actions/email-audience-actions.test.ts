/**
 * @jest-environment node
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAdminOrManager } from "@/lib/auth/admin-auth";
import {
  deleteSavedAudience,
  getSavedAudiences,
  saveAudience,
} from "@/actions/admin/email-audience-actions";
import { spec } from "../helpers/audience";

jest.mock("@/lib/auth/admin-auth", () => ({
  requireAdmin: jest.fn(),
  requireAdminOrManager: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    emailAudienceSegment: {
      findMany: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    logs: { create: jest.fn() },
  },
}));

const db = prisma as unknown as {
  emailAudienceSegment: Record<"findMany" | "create" | "deleteMany", jest.Mock>;
  logs: { create: jest.Mock };
};
const ID = "6f1c2a7e-1b2c-4d3e-8f9a-0b1c2d3e4f5a";

beforeEach(() => {
  (requireAdmin as jest.Mock).mockResolvedValue({ id: "admin-1" });
  (requireAdminOrManager as jest.Mock).mockResolvedValue({ id: "admin-1" });
});

describe("getSavedAudiences", () => {
  it("lists audiences by name and hides one that no longer validates", async () => {
    db.emailAudienceSegment.findMany.mockResolvedValue([
      {
        id: "a",
        name: "Lagos",
        spec: spec({ filters: { location: "Lagos" } }),
        created_at: new Date("2026-12-01T10:00:00Z"),
      },
      {
        id: "b",
        name: "Broken",
        spec: { base: "retired_group" },
        created_at: new Date(),
      },
    ]);
    const result = await getSavedAudiences();
    if (!result.success) throw new Error("expected success");
    expect(result.data).toEqual([
      {
        id: "a",
        name: "Lagos",
        spec: spec({ filters: { location: "Lagos" } }),
        createdAt: "2026-12-01T10:00:00.000Z",
      },
    ]);
    expect(db.emailAudienceSegment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { name: "asc" }, take: 200 }),
    );
  });

  it("returns the real auth error for anyone not allowed", async () => {
    (requireAdminOrManager as jest.Mock).mockRejectedValue(
      new Error("Not authenticated"),
    );
    expect(await getSavedAudiences()).toEqual({
      success: false,
      error: "Not authenticated",
    });
  });
});

describe("saveAudience", () => {
  it("saves the validated spec under a trimmed name and logs it", async () => {
    db.emailAudienceSegment.create.mockResolvedValue({ id: "new-1" });
    const result = await saveAudience({
      name: "  Lagos donors ",
      spec: spec({ base: "donors", excludeEmails: ["A@B.com"] }),
    });
    expect(result).toEqual({ success: true, data: { id: "new-1" } });
    expect(db.emailAudienceSegment.create.mock.calls[0][0].data).toEqual({
      name: "Lagos donors",
      spec: spec({ base: "donors", excludeEmails: ["a@b.com"] }),
      created_by: "admin-1",
    });
    expect(db.logs.create).toHaveBeenCalledWith({
      data: { action: "email-audience:new-1", admin_id: "admin-1" },
    });
  });

  it("refuses a missing name or an invalid spec without touching the database", async () => {
    expect(await saveAudience({ name: "", spec: spec() })).toEqual({
      success: false,
      error: "Give this audience a name",
    });
    const bad = await saveAudience({
      name: "x",
      spec: spec({
        filters: { joinedFrom: "2026-05-01", joinedTo: "2026-01-01" },
      }),
    });
    expect(bad.success).toBe(false);
    expect(db.emailAudienceSegment.create).not.toHaveBeenCalled();
  });

  it("gives a friendly message when the name is already used", async () => {
    db.emailAudienceSegment.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("dup", {
        code: "P2002",
        clientVersion: "t",
      }),
    );
    expect(await saveAudience({ name: "Lagos", spec: spec() })).toEqual({
      success: false,
      error: "An audience with that name already exists",
    });
  });

  it("only lets an admin save", async () => {
    (requireAdmin as jest.Mock).mockRejectedValue(
      new Error("Admin access required"),
    );
    expect(await saveAudience({ name: "x", spec: spec() })).toEqual({
      success: false,
      error: "Admin access required",
    });
    expect(db.emailAudienceSegment.create).not.toHaveBeenCalled();
  });
});

describe("deleteSavedAudience", () => {
  it("deletes one audience and logs it", async () => {
    db.emailAudienceSegment.deleteMany.mockResolvedValue({ count: 1 });
    expect(await deleteSavedAudience(ID)).toEqual({ success: true });
    expect(db.emailAudienceSegment.deleteMany).toHaveBeenCalledWith({
      where: { id: ID },
    });
    expect(db.logs.create).toHaveBeenCalledWith({
      data: { action: `email-audience-delete:${ID}`, admin_id: "admin-1" },
    });
  });

  it("says so when it was already removed, and rejects a bad id", async () => {
    db.emailAudienceSegment.deleteMany.mockResolvedValue({ count: 0 });
    expect(await deleteSavedAudience(ID)).toEqual({
      success: false,
      error: "That audience was already removed",
    });
    expect(await deleteSavedAudience("nope")).toEqual({
      success: false,
      error: "Unknown audience",
    });
  });

  it("only lets an admin delete", async () => {
    (requireAdmin as jest.Mock).mockRejectedValue(
      new Error("Admin access required"),
    );
    expect((await deleteSavedAudience(ID)).error).toBe("Admin access required");
    expect(db.emailAudienceSegment.deleteMany).not.toHaveBeenCalled();
  });
});
