/**
 * @jest-environment node
 */
import {
  syncMilestoneRequirements,
  syncMilestoneRequirementsSafely,
  assertCauseAcceptingDonations,
} from "@/lib/causes/proof-milestones";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findUnique: jest.fn() },
    campaign_proof_requirements: { createMany: jest.fn() },
  },
}));

jest.mock("@/services/mail", () => ({
  sendProofUpdateRequiredEmail: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import { sendProofUpdateRequiredEmail } from "@/services/mail";

const mockPrisma = prisma as any;
const mockMail = sendProofUpdateRequiredEmail as jest.Mock;

describe("syncMilestoneRequirements", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates requirements for newly crossed thresholds (e.g., 25% and 50%)", async () => {
    mockPrisma.cause.findUnique.mockResolvedValue({
      id: "cause-1",
      userId: "user-1",
      title: "Test Cause",
      raised: 5000,
      goal: 10000,
      user: { email: "creator@test.com", fullName: "Creator" },
    });

    mockPrisma.campaign_proof_requirements.createMany.mockResolvedValue({
      count: 2,
    });

    await syncMilestoneRequirements("cause-1");

    expect(
      mockPrisma.campaign_proof_requirements.createMany,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ milestone: 25, cause_id: "cause-1" }),
          expect.objectContaining({ milestone: 50, cause_id: "cause-1" }),
        ]),
        skipDuplicates: true,
      }),
    );
    expect(mockMail).toHaveBeenCalledTimes(1);
  });

  it("does nothing and sends no email if goal is 0 or missing", async () => {
    mockPrisma.cause.findUnique.mockResolvedValue({
      id: "cause-1",
      userId: "user-1",
      title: "Test",
      raised: 5000,
      goal: 0,
      user: { email: "creator@test.com", fullName: "Creator" },
    });

    await syncMilestoneRequirements("cause-1");

    expect(
      mockPrisma.campaign_proof_requirements.createMany,
    ).not.toHaveBeenCalled();
    expect(mockMail).not.toHaveBeenCalled();
  });

  it("is idempotent: does not send email if no NEW requirements were created", async () => {
    mockPrisma.cause.findUnique.mockResolvedValue({
      id: "cause-1",
      userId: "user-1",
      title: "Test",
      raised: 5000,
      goal: 10000,
      user: { email: "creator@test.com", fullName: "Creator" },
    });

    mockPrisma.campaign_proof_requirements.createMany.mockResolvedValue({
      count: 0,
    });

    await syncMilestoneRequirements("cause-1");

    expect(mockMail).not.toHaveBeenCalled();
  });
});

describe("assertCauseAcceptingDonations", () => {
  beforeEach(() => jest.clearAllMocks());

  it("throws when cause does not exist or is soft-deleted", async () => {
    mockPrisma.cause.findUnique.mockResolvedValueOnce(null);
    await expect(assertCauseAcceptingDonations("cause-1")).rejects.toThrow(
      "Campaign not found.",
    );

    mockPrisma.cause.findUnique.mockResolvedValueOnce({
      compliance_paused: false,
      status: "approved",
      deleted_at: new Date(),
    });
    await expect(assertCauseAcceptingDonations("cause-1")).rejects.toThrow(
      "Campaign not found.",
    );
  });

  it("throws when cause is pending or rejected", async () => {
    mockPrisma.cause.findUnique.mockResolvedValueOnce({
      compliance_paused: false,
      status: "pending",
      deleted_at: null,
    });
    await expect(assertCauseAcceptingDonations("cause-1")).rejects.toThrow(
      "This campaign is not currently accepting donations.",
    );
  });

  it("throws an error if the cause is compliance_paused", async () => {
    mockPrisma.cause.findUnique.mockResolvedValue({
      compliance_paused: true,
      status: "approved",
      deleted_at: null,
    });

    await expect(assertCauseAcceptingDonations("cause-1")).rejects.toThrow(
      "This campaign is not currently accepting donations.",
    );
  });

  it("passes silently if the cause is approved, active, and not paused", async () => {
    mockPrisma.cause.findUnique.mockResolvedValue({
      compliance_paused: false,
      status: "approved",
      deleted_at: null,
    });

    await expect(
      assertCauseAcceptingDonations("cause-1"),
    ).resolves.not.toThrow();
  });
});

describe("syncMilestoneRequirementsSafely", () => {
  it("logs a failed sync instead of failing the payment", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.cause.findUnique.mockRejectedValue(new Error("db down"));

    try {
      await expect(
        syncMilestoneRequirementsSafely("cause-1"),
      ).resolves.toBeUndefined();
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
