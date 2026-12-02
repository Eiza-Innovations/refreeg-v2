/**
 * @jest-environment node
 */
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAdminOrManager } from "@/lib/auth/admin-auth";
import { clearTriggerCache } from "@/lib/email/triggers";
import { revalidatePath } from "next/cache";
import {
  getEmailTriggers,
  setEmailTrigger,
} from "@/actions/admin/email-actions";

jest.mock("@/lib/auth/admin-auth", () => ({
  requireAdmin: jest.fn(),
  requireAdminOrManager: jest.fn(),
}));
jest.mock("@/lib/email/triggers", () => ({ clearTriggerCache: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    emailTrigger: { findMany: jest.fn(), upsert: jest.fn() },
    logs: { create: jest.fn() },
  },
}));

const db = prisma as unknown as {
  emailTrigger: { findMany: jest.Mock; upsert: jest.Mock };
  logs: { create: jest.Mock };
};
const mockAdmin = requireAdmin as jest.Mock;
const mockManager = requireAdminOrManager as jest.Mock;

const admin = { id: "admin-1", email: "admin@refreeg.com", name: "Kemi" };

beforeEach(() => {
  mockAdmin.mockResolvedValue(admin);
  mockManager.mockResolvedValue(admin);
});

describe("access", () => {
  it("lets a manager read but only an admin change things", async () => {
    mockAdmin.mockRejectedValue(new Error("Admin access required"));

    expect(await setEmailTrigger("proof_posted", false)).toEqual({
      success: false,
      error: "Admin access required",
    });
    db.emailTrigger.findMany.mockResolvedValue([]);
    expect((await getEmailTriggers()).success).toBe(true);
    expect(db.emailTrigger.upsert).not.toHaveBeenCalled();
  });

  it("returns the real auth error for anyone else", async () => {
    mockManager.mockRejectedValue(new Error("Not authenticated"));
    expect(await getEmailTriggers()).toEqual({
      success: false,
      error: "Not authenticated",
    });
  });
});

describe("getEmailTriggers", () => {
  it("shows every event, with switched-off ones disabled", async () => {
    db.emailTrigger.findMany.mockResolvedValue([{ event_key: "proof_posted" }]);
    const result = await getEmailTriggers();
    if (!result.success) throw new Error("expected success");
    const byKey = Object.fromEntries(result.data.map((t) => [t.key, t]));
    expect(byKey.proof_posted.enabled).toBe(false);
    expect(byKey.proof_due.enabled).toBe(true);
    expect(byKey.donation).toMatchObject({ required: true, enabled: true });
  });

  it("keeps a required event on even if a stray row says off", async () => {
    db.emailTrigger.findMany.mockResolvedValue([{ event_key: "donation" }]);
    const result = await getEmailTriggers();
    if (!result.success) throw new Error("expected success");
    expect(result.data.find((t) => t.key === "donation")?.enabled).toBe(true);
  });
});

describe("setEmailTrigger", () => {
  it("saves the switch, logs it, drops the cache and refreshes the page", async () => {
    expect(await setEmailTrigger("proof_posted", false)).toEqual({
      success: true,
    });
    expect(db.emailTrigger.upsert).toHaveBeenCalledWith({
      where: { event_key: "proof_posted" },
      create: {
        event_key: "proof_posted",
        enabled: false,
        updated_by: "admin-1",
      },
      update: { enabled: false, updated_by: "admin-1" },
    });
    expect(db.logs.create).toHaveBeenCalledWith({
      data: { action: "email-trigger:proof_posted:off", admin_id: "admin-1" },
    });
    expect(clearTriggerCache).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(
      "/dashboard/admin/notifications",
    );
  });

  it("refuses to switch off a required event", async () => {
    const result = await setEmailTrigger("donation", false);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/required/);
    expect(db.emailTrigger.upsert).not.toHaveBeenCalled();
  });

  it("refuses an unknown event", async () => {
    expect(await setEmailTrigger("made_up", false)).toEqual({
      success: false,
      error: "Unknown notification event",
    });
    expect(db.emailTrigger.upsert).not.toHaveBeenCalled();
  });

  it("reports a database failure", async () => {
    db.emailTrigger.upsert.mockRejectedValue(new Error("db down"));
    expect(await setEmailTrigger("proof_posted", true)).toEqual({
      success: false,
      error: "db down",
    });
  });
});
