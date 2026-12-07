/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    kyc_verifications: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    $executeRaw: jest.fn(),
  },
}));

jest.mock("@/actions/users/auth-actions", () => ({
  getCurrentUser: jest.fn(),
}));

jest.mock("@/lib/auth/admin-auth", () => ({
  isAdminOrManager: jest.fn(),
}));

jest.mock("@/lib/admin/activity-log", () => ({
  logAdminActivity: jest.fn(),
}));

jest.mock("@/services/mail", () => ({
  sendKycSubmittedEmail: jest.fn(),
  sendKycApprovedEmail: jest.fn(),
  sendKycRejectedEmail: jest.fn(),
  sendKycSubmissionAdminNotification: jest.fn(),
  sendKycReminderEmail: jest.fn(),
  sendKycResubmittedEmail: jest.fn(),
}));

jest.mock("@/lib/s3/s3-utils", () => ({
  uploadToS3: jest.fn(),
  generateS3Key: jest.fn(() => "kyc/user-1/doc.pdf"),
}));

jest.mock("@/lib/didit-processing", () => ({
  syncDiditSessionForRow: jest.fn(),
}));

jest.mock("@/lib/didit", () => ({
  ...jest.requireActual("@/lib/didit"),
  fetchDiditDecision: jest.fn(),
  pushDiditStatusUpdate: jest.fn(),
}));

import { fetchDiditDecision, pushDiditStatusUpdate } from "@/lib/didit";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/actions/users/auth-actions";
import { isAdminOrManager } from "@/lib/auth/admin-auth";
import { logAdminActivity } from "@/lib/admin/activity-log";
import { sendKycApprovedEmail, sendKycReminderEmail } from "@/services/mail";
import { syncDiditSessionForRow } from "@/lib/didit-processing";
import {
  resubmitKycRequest,
  getAdminKycQueueSnapshot,
  getVerificationStatus,
  updateVerificationStatus,
  sendKycReminderToUnverifiedUsers,
} from "@/actions/users/kyc-actions";

const mockPrisma = prisma as unknown as {
  kyc_verifications: {
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    findMany: jest.Mock;
  };
  user: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
  };
  $queryRaw: jest.Mock;
  $transaction: jest.Mock;
};

const flushEmail = () => new Promise((resolve) => setTimeout(resolve, 0));

const personalData = {
  fullName: "Test User",
  dob: "1990-01-01",
  phone: "08012345678",
  address: "123 Street",
  city: "Lagos",
  state: "LA",
  postal: "100001",
  country: "NG",
};

describe("kyc-actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getCurrentUser as jest.Mock).mockResolvedValue({ id: "user-1" });
    (isAdminOrManager as jest.Mock).mockResolvedValue(false);
    (syncDiditSessionForRow as jest.Mock).mockReset();
    (sendKycReminderEmail as jest.Mock).mockResolvedValue({ success: true });
  });

  it("loads the admin queue without running reconciliation or writes", async () => {
    (isAdminOrManager as jest.Mock).mockResolvedValue(true);
    mockPrisma.$queryRaw.mockResolvedValue([]);
    const result = await getAdminKycQueueSnapshot();
    expect(result.error).toBeNull();
    expect(syncDiditSessionForRow).not.toHaveBeenCalled();
    expect(mockPrisma.kyc_verifications.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.kyc_verifications.updateMany).not.toHaveBeenCalled();
  });

  it("renders a queue date after the cached row has been serialized", async () => {
    (isAdminOrManager as jest.Mock).mockResolvedValue(true);
    mockPrisma.$queryRaw
      .mockResolvedValueOnce([
        {
          id: "kyc-1",
          user_id: "user-1",
          status: "pending",
          document_type: "didit",
          full_name: "Ada",
          created_at: "2026-12-07T10:00:00.000Z",
        },
      ])
      .mockResolvedValueOnce([{ status: "pending", count: 1 }]);
    const result = await getAdminKycQueueSnapshot();
    expect(result.error).toBeNull();
    expect(result.items[0].submittedAt).toBe("2026-12-07T10:00:00.000Z");
    expect(result.counts["needs-review"]).toBe(1);
  });

  describe("getVerificationStatus", () => {
    it("returns verification with proxied document URL", async () => {
      mockPrisma.kyc_verifications.findFirst.mockResolvedValue({
        id: "kyc-1",
        user_id: "user-1",
        status: "pending",
        document_url: "kyc/user-1/doc.pdf",
      });

      const result = await getVerificationStatus("user-1");

      expect(result.error).toBeNull();
      expect(result.status?.document_url).toBe(
        "/api/s3/image?key=kyc%2Fuser-1%2Fdoc.pdf",
      );
    });

    it("returns null status when no record exists", async () => {
      mockPrisma.kyc_verifications.findFirst.mockResolvedValue(null);

      const result = await getVerificationStatus("user-1");

      expect(result).toEqual({ status: null, error: null });
    });

    it("falls back to in_progress for legacy Didit sessions without UUID", async () => {
      mockPrisma.kyc_verifications.findFirst.mockResolvedValue({
        id: "kyc-1",
        user_id: "user-1",
        status: "pending",
        document_type: "didit",
        document_url: "https://verify.didit.me/session/shortURL",
      });

      const result = await getVerificationStatus("user-1");

      expect(result.error).toBeNull();
      expect(result.status?.status).toBe("in_progress");
      expect(result.status?.document_url).toBe(
        "https://verify.didit.me/session/shortURL",
      );
    });

    it("keeps pending status when the sync leaves the row unchanged", async () => {
      const verification = {
        id: "kyc-2",
        user_id: "user-1",
        status: "pending",
        document_type: "didit",
        document_url:
          "sess-123:::https://verification.didit.me/v3/session/sess-123",
      };
      mockPrisma.kyc_verifications.findFirst.mockResolvedValue(verification);
      (syncDiditSessionForRow as jest.Mock).mockResolvedValue(false);
      const result = await getVerificationStatus("user-1");
      expect(syncDiditSessionForRow).toHaveBeenCalledWith(verification);
      expect(result.status?.status).toBe("pending");
      expect(mockPrisma.kyc_verifications.findUnique).not.toHaveBeenCalled();
    });

    it.each([
      [null, false, "Not authenticated"],
      [{ id: "other-user" }, false, "Unauthorized"],
    ])(
      "rejects an unauthorized status lookup: %s",
      async (user, admin, error) => {
        (getCurrentUser as jest.Mock).mockResolvedValue(user);
        (isAdminOrManager as jest.Mock).mockResolvedValue(admin);
        expect(await getVerificationStatus("user-1")).toEqual({
          status: null,
          error,
        });
        expect(mockPrisma.kyc_verifications.findFirst).not.toHaveBeenCalled();
        expect(syncDiditSessionForRow).not.toHaveBeenCalled();
      },
    );

    it("allows an admin to read another applicant's status", async () => {
      (getCurrentUser as jest.Mock).mockResolvedValue({ id: "admin-1" });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      mockPrisma.kyc_verifications.findFirst.mockResolvedValue(null);
      expect(await getVerificationStatus("user-1")).toEqual({
        status: null,
        error: null,
      });
      expect(isAdminOrManager).toHaveBeenCalledWith("admin-1");
    });

    it.each([
      ["sess-456", "https://verification.didit.me/v3/session/sess-456"],
      ["uuid-123", "https://verify.didit.me/session/shortURL"],
    ])(
      "syncs an open Didit session %s and returns its refreshed status",
      async (sessionId, sessionUrl) => {
        const verification = {
          id: "kyc-1",
          user_id: "user-1",
          status: "pending",
          document_type: "didit",
          document_url: `${sessionId}:::${sessionUrl}`,
        };
        mockPrisma.kyc_verifications.findFirst.mockResolvedValue(verification);
        (syncDiditSessionForRow as jest.Mock).mockResolvedValue(true);
        mockPrisma.kyc_verifications.findUnique.mockResolvedValue({
          ...verification,
          status: "approved",
        });

        const result = await getVerificationStatus("user-1");

        expect(syncDiditSessionForRow).toHaveBeenCalledWith(verification);
        expect(mockPrisma.kyc_verifications.findUnique).toHaveBeenCalledWith({
          where: { id: verification.id },
        });
        expect(result.error).toBeNull();
        expect(result.status?.status).toBe("approved");
        expect(result.status?.document_url).toBe(sessionUrl);
      },
    );

    it("returns a refreshed approval for a rejected Didit record", async () => {
      const verification = {
        id: "kyc-1",
        user_id: "user-1",
        status: "rejected",
        document_type: "didit",
        document_url: "uuid-123:::https://verify.didit.me/session/shortURL",
      };
      mockPrisma.kyc_verifications.findFirst.mockResolvedValue(verification);
      (syncDiditSessionForRow as jest.Mock).mockResolvedValue(true);
      mockPrisma.kyc_verifications.findUnique.mockResolvedValue({
        ...verification,
        status: "approved",
      });
      const result = await getVerificationStatus("user-1");
      expect(syncDiditSessionForRow).toHaveBeenCalledWith(verification);
      expect(result.status?.status).toBe("approved");
    });
  });

  describe("updateVerificationStatus", () => {
    it("returns error when not authenticated", async () => {
      (getCurrentUser as jest.Mock).mockResolvedValue(null);

      const result = await updateVerificationStatus("kyc-1", "approved");

      expect(result).toEqual({ error: "Not authenticated" });
    });

    it("returns error when user is not admin or manager", async () => {
      (getCurrentUser as jest.Mock).mockResolvedValue({ id: "user-1" });
      (isAdminOrManager as jest.Mock).mockResolvedValue(false);

      const result = await updateVerificationStatus("kyc-1", "approved");

      expect(result).toEqual({ error: "Unauthorized" });
    });

    it("approves verification and sends email", async () => {
      (getCurrentUser as jest.Mock).mockResolvedValue({ id: "admin-1" });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      mockPrisma.kyc_verifications.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.kyc_verifications.findUnique.mockResolvedValue({
        user_id: "user-1",
        status: "pending",
        full_name: "Test User",
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        email: "user@test.com",
      });
      mockPrisma.user.update.mockResolvedValue({});
      mockPrisma.$queryRaw.mockResolvedValue([]);

      const result = await updateVerificationStatus("kyc-1", "approved");
      await flushEmail();

      expect(result).toEqual({ error: null });
      expect(logAdminActivity).toHaveBeenCalledWith("approve-kyc", "admin-1");
      expect(sendKycApprovedEmail).toHaveBeenCalledWith(
        "user@test.com",
        "Test User",
      );
      expect(revalidatePath).toHaveBeenCalledWith("/dashboard/admin/users");
    });

    it("skips the email and Didit sync when the decision is already in place", async () => {
      (getCurrentUser as jest.Mock).mockResolvedValue({ id: "admin-1" });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      mockPrisma.kyc_verifications.findUnique.mockResolvedValue({
        user_id: "user-1",
        status: "approved",
        full_name: "Test User",
        document_type: "didit",
        document_url: "https://verification.didit.me/session/abc",
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        email: "user@test.com",
      });

      const result = await updateVerificationStatus("kyc-1", "approved");
      await flushEmail();

      expect(result).toEqual({ error: null, alreadyProcessed: true });
      expect(mockPrisma.kyc_verifications.updateMany).not.toHaveBeenCalled();
      expect(sendKycApprovedEmail).not.toHaveBeenCalled();
      expect(logAdminActivity).not.toHaveBeenCalled();
    });

    it("skips side effects when a concurrent submit claimed the decision first", async () => {
      (getCurrentUser as jest.Mock).mockResolvedValue({ id: "admin-1" });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      mockPrisma.kyc_verifications.updateMany.mockResolvedValue({ count: 0 });
      mockPrisma.kyc_verifications.findUnique.mockResolvedValue({
        user_id: "user-1",
        status: "pending",
        full_name: "Test User",
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        email: "user@test.com",
      });

      const result = await updateVerificationStatus("kyc-1", "approved");
      await flushEmail();

      expect(result).toEqual({ error: null, alreadyProcessed: true });
      expect(sendKycApprovedEmail).not.toHaveBeenCalled();
      expect(logAdminActivity).not.toHaveBeenCalled();
    });
  });

  it.each(["missing-nodes", "provider-failure"])(
    "protects a new resubmission when Didit has %s",
    async (mode) => {
      (getCurrentUser as jest.Mock).mockResolvedValue({ id: "admin-1" });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      const id = "a32981b1-12bb-4234-875b-d9192bffab7c";
      mockPrisma.kyc_verifications.findUnique.mockResolvedValue({
        id,
        user_id: "user-1",
        status: "pending",
        document_type: "didit",
        document_url: `${id}:::https://verify.didit.me/session`,
      });
      jest
        .mocked(fetchDiditDecision)
        .mockResolvedValue(
          mode === "missing-nodes"
            ? {}
            : { liveness_checks: [{ node_id: "live-1" }] },
        );
      jest.mocked(pushDiditStatusUpdate).mockResolvedValue({
        ok: false,
        skipped: false,
        error: "Didit unavailable",
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        email: "user@example.com",
      });
      const result = await resubmitKycRequest({
        verificationId: id,
        redo: ["selfie"],
        message: "Please take a new selfie",
      });
      expect(result).toEqual({ error: null, diditSynced: false });
      expect(mockPrisma.kyc_verifications.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "resubmitted",
            didit_resubmission_registered: false,
            admin_notified_at: null,
            admin_notification_claimed_at: null,
          }),
        }),
      );
    },
  );

  describe("sendKycReminderToUnverifiedUsers", () => {
    it("returns unauthorized when user lacks permission", async () => {
      (getCurrentUser as jest.Mock).mockResolvedValue({ id: "user-1" });
      (isAdminOrManager as jest.Mock).mockResolvedValue(false);

      const result = await sendKycReminderToUnverifiedUsers();

      expect(result).toEqual({
        sent: 0,
        failed: 0,
        skipped: 0,
        error: "Unauthorized",
      });
    });

    it("sends reminders to eligible unverified users", async () => {
      (getCurrentUser as jest.Mock).mockResolvedValue({ id: "admin-1" });
      (isAdminOrManager as jest.Mock).mockResolvedValue(true);
      mockPrisma.user.findMany.mockResolvedValue([
        { id: "u1", email: "a@test.com", fullName: "Alice" },
        { id: "u2", email: "b@test.com", fullName: "Bob" },
      ]);
      mockPrisma.kyc_verifications.findMany.mockResolvedValue([
        { user_id: "u2" },
      ]);

      const result = await sendKycReminderToUnverifiedUsers();

      expect(result).toEqual({
        sent: 1,
        failed: 0,
        skipped: 1,
        error: null,
      });
      expect(sendKycReminderEmail).toHaveBeenCalledTimes(1);
      expect(sendKycReminderEmail).toHaveBeenCalledWith("a@test.com", "Alice");
    });
  });
});
