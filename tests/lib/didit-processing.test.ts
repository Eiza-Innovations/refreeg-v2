/** @jest-environment node */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    kyc_verifications: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
    user: { findUnique: jest.fn(), updateMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock("@/lib/didit", () => ({
  ...jest.requireActual("@/lib/didit"),
  fetchDiditDecision: jest.fn(),
}));
jest.mock("@/lib/rewards/kyc-referral", () => ({
  issueReferralRewardOnKycApproval: jest.fn(),
}));
jest.mock("@/services/mail", () => ({
  sendKycApprovedEmail: jest.fn(),
  sendKycRejectedEmail: jest.fn(),
  sendKycResubmittedEmail: jest.fn(),
  sendKycSubmittedEmail: jest.fn(),
  sendKycSubmissionAdminNotification: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import { fetchDiditDecision } from "@/lib/didit";
import {
  processDiditDecisionPayload,
  syncDiditSessionForRow,
} from "@/lib/didit-processing";
import {
  sendKycApprovedEmail,
  sendKycSubmissionAdminNotification,
  sendKycResubmittedEmail,
} from "@/services/mail";

const db = jest.mocked(prisma);
const sessionId = "a32981b1-12bb-4234-875b-d9192bffab7c";
const row = {
  id: "kyc-1",
  user_id: "user-1",
  status: "pending",
  document_type: "didit",
  document_url: sessionId,
  full_name: "Test User",
  created_at: new Date("2026-12-01"),
  didit_resubmission_registered: false,
};
const decision = (status: string) => ({
  session_id: sessionId,
  vendor_data: row.user_id,
  status,
});

beforeEach(() => {
  jest.resetAllMocks();
  (db.$transaction as jest.Mock).mockImplementation((run) => run(prisma));
  db.kyc_verifications.findFirst
    .mockResolvedValueOnce(row as never)
    .mockResolvedValue(null);
  db.kyc_verifications.updateMany.mockResolvedValue({ count: 1 });
  db.user.findUnique.mockResolvedValue({ email: "user@example.com" } as never);
  jest
    .mocked(sendKycSubmissionAdminNotification)
    .mockResolvedValue({ success: true, sent: 1, failed: 0 });
});

describe("Didit decision processing", () => {
  it("ignores a stale session instead of touching a different open attempt", async () => {
    db.kyc_verifications.findFirst
      .mockReset()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        ...row,
        document_url: "new-session:::https://verify.didit.me/new",
      } as never);
    const result = await processDiditDecisionPayload(decision("Approved"));
    expect(result.body.message).toBe("Stale session ignored");
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(sendKycApprovedEmail).not.toHaveBeenCalled();
  });

  it("ignores an older attempt superseded by a newer one", async () => {
    db.kyc_verifications.findFirst
      .mockReset()
      .mockResolvedValueOnce(row as never)
      .mockResolvedValueOnce({ id: "newer-kyc" } as never);
    expect(
      (await processDiditDecisionPayload(decision("Approved"))).body.message,
    ).toBe("Superseded session ignored");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it.each(["Pending", "Approved", "Declined"])(
    "does not let an old %s decision undo an admin resubmission request",
    async (status) => {
      db.kyc_verifications.findFirst
        .mockReset()
        .mockResolvedValueOnce({ ...row, status: "resubmitted" } as never)
        .mockResolvedValue(null);
      expect(
        (await processDiditDecisionPayload(decision(status))).body.message,
      ).toBe("Awaiting resubmission");
      expect(db.$transaction).not.toHaveBeenCalled();
      expect(db.kyc_verifications.updateMany).not.toHaveBeenCalled();
      expect(sendKycSubmissionAdminNotification).not.toHaveBeenCalled();
      expect(sendKycApprovedEmail).not.toHaveBeenCalled();
    },
  );

  it.each(["Resubmitted", "In Progress"])(
    "registers Didit's %s acknowledgement without changing the local request",
    async (status) => {
      db.kyc_verifications.findFirst
        .mockReset()
        .mockResolvedValueOnce({ ...row, status: "resubmitted" } as never)
        .mockResolvedValue(null);
      await processDiditDecisionPayload(decision(status));
      expect(db.kyc_verifications.updateMany).toHaveBeenCalledWith({
        where: { id: row.id, status: "resubmitted", updated_at: undefined },
        data: { didit_resubmission_registered: true },
      });
      expect(db.$transaction).not.toHaveBeenCalled();
      expect(sendKycResubmittedEmail).not.toHaveBeenCalled();
    },
  );

  it("accepts the next decision once Didit registered the resubmission", async () => {
    db.kyc_verifications.findFirst
      .mockReset()
      .mockResolvedValueOnce({
        ...row,
        status: "resubmitted",
        didit_resubmission_registered: true,
      } as never)
      .mockResolvedValue(null);
    await processDiditDecisionPayload(decision("Approved"));
    expect(db.kyc_verifications.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "approved" }),
      }),
    );
    expect(sendKycApprovedEmail).toHaveBeenCalledWith(
      "user@example.com",
      "Test User",
    );
  });

  it("does not send duplicate resubmission emails for repeated acknowledgements", async () => {
    db.kyc_verifications.findFirst
      .mockReset()
      .mockResolvedValueOnce({
        ...row,
        status: "resubmitted",
        didit_resubmission_registered: true,
      } as never)
      .mockResolvedValue(null);
    await processDiditDecisionPayload(decision("Resubmitted"));
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(sendKycResubmittedEmail).not.toHaveBeenCalled();
  });

  it("claims one notification round and records delivery separately", async () => {
    await processDiditDecisionPayload(decision("In Review"));
    const claim = db.kyc_verifications.updateMany.mock.calls.find(
      ([args]) => args.data.admin_notification_claimed_at instanceof Date,
    )![0];
    expect(claim.where).toEqual(
      expect.objectContaining({
        id: row.id,
        status: "pending",
        admin_notified_at: null,
        OR: [
          { admin_notification_claimed_at: null },
          { admin_notification_claimed_at: { lt: expect.any(Date) } },
        ],
      }),
    );
    expect(sendKycSubmissionAdminNotification).toHaveBeenCalledTimes(1);
    expect(db.kyc_verifications.updateMany).toHaveBeenLastCalledWith({
      where: {
        id: row.id,
        admin_notification_claimed_at: claim.data.admin_notification_claimed_at,
      },
      data: {
        admin_notified_at: expect.any(Date),
        admin_notification_claimed_at: null,
      },
    });
  });

  it("sends no admin email when another invocation owns the claim", async () => {
    db.kyc_verifications.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    await processDiditDecisionPayload(decision("In Review"));
    expect(sendKycSubmissionAdminNotification).not.toHaveBeenCalled();
  });

  it.each(["throws", "fails"])(
    "releases its claim when sending %s so a later sync can retry",
    async (mode) => {
      if (mode === "throws")
        jest
          .mocked(sendKycSubmissionAdminNotification)
          .mockRejectedValueOnce(new Error("Admin lookup failed"));
      else
        jest.mocked(sendKycSubmissionAdminNotification).mockResolvedValueOnce({
          success: false,
          sent: 0,
          failed: 1,
          error: "SMTP failed",
        });
      await processDiditDecisionPayload(decision("In Review"));
      const claim = db.kyc_verifications.updateMany.mock.calls.find(
        ([args]) => args.data.admin_notification_claimed_at instanceof Date,
      )![0];
      expect(db.kyc_verifications.updateMany).toHaveBeenLastCalledWith({
        where: {
          id: row.id,
          admin_notification_claimed_at:
            claim.data.admin_notification_claimed_at,
        },
        data: { admin_notification_claimed_at: null },
      });
    },
  );
});

it("does not overwrite or email after a concurrent admin decision", async () => {
  db.kyc_verifications.updateMany.mockResolvedValueOnce({ count: 0 });
  expect(
    (await processDiditDecisionPayload(decision("Approved"))).body.message,
  ).toBe("Concurrent decision preserved");
  expect(db.user.updateMany).not.toHaveBeenCalled();
  expect(sendKycApprovedEmail).not.toHaveBeenCalled();
});

describe("Didit session sync", () => {
  it.each(["Not Started", "In Progress", "in_progress"])(
    "moves an unstarted pending session to in_progress for %s",
    async (status) => {
      jest.mocked(fetchDiditDecision).mockResolvedValue({ status });
      expect(await syncDiditSessionForRow(row)).toBe(true);
      expect(db.kyc_verifications.updateMany).toHaveBeenCalledWith({
        where: { id: row.id, status: "pending" },
        data: { status: "in_progress" },
      });
      expect(db.$transaction).not.toHaveBeenCalled();
    },
  );

  it.each([null, {}, { status: "Awaiting User" }])(
    "leaves a session unchanged for %s",
    async (result) => {
      jest.mocked(fetchDiditDecision).mockResolvedValue(result);
      expect(await syncDiditSessionForRow(row)).toBe(false);
      expect(db.kyc_verifications.updateMany).not.toHaveBeenCalled();
    },
  );

  it("does not fetch a session with a legacy URL", async () => {
    expect(
      await syncDiditSessionForRow({
        ...row,
        document_url: "https://verify.didit.me/legacy",
      }),
    ).toBe(false);
    expect(fetchDiditDecision).not.toHaveBeenCalled();
  });

  it("does not reprocess an already notified review round", async () => {
    jest.mocked(fetchDiditDecision).mockResolvedValue({ status: "In Review" });
    expect(
      await syncDiditSessionForRow({ ...row, admin_notified_at: new Date() }),
    ).toBe(false);
    expect(db.kyc_verifications.findFirst).not.toHaveBeenCalled();
  });

  it("processes an approval using the real processor with session and user fallbacks", async () => {
    jest.mocked(fetchDiditDecision).mockResolvedValue({ status: "Approved" });
    expect(await syncDiditSessionForRow(row)).toBe(true);
    expect(db.kyc_verifications.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { document_url: sessionId },
            { document_url: { startsWith: `${sessionId}:::` } },
          ],
        }),
      }),
    );
    expect(sendKycApprovedEmail).toHaveBeenCalledWith(
      "user@example.com",
      "Test User",
    );
  });

  it("keeps a rejected record unchanged when Didit still reports declined", async () => {
    jest.mocked(fetchDiditDecision).mockResolvedValue({ status: "Declined" });
    expect(await syncDiditSessionForRow({ ...row, status: "rejected" })).toBe(
      false,
    );
    expect(db.kyc_verifications.findFirst).not.toHaveBeenCalled();
  });

  it("protects a local resubmission when polling an old approval", async () => {
    jest.mocked(fetchDiditDecision).mockResolvedValue({ status: "Approved" });
    db.kyc_verifications.findFirst
      .mockReset()
      .mockResolvedValueOnce({ ...row, status: "resubmitted" } as never)
      .mockResolvedValue(null);
    await syncDiditSessionForRow({ ...row, status: "resubmitted" });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(sendKycApprovedEmail).not.toHaveBeenCalled();
  });
});
