/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => {
  const prisma: any = {
    user: { update: jest.fn() },
    organization: { update: jest.fn(), updateMany: jest.fn() },
    organizationMember: { findFirst: jest.fn() },
    organizationVerification: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  prisma.$transaction = jest.fn((input: any) =>
    typeof input === "function" ? input(prisma) : Promise.all(input),
  );
  return { prisma };
});
jest.mock("@/lib/auth/auth", () => ({ auth: jest.fn() }));
jest.mock("next/server", () => ({ after: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/services/mail", () => ({
  sendOrganizationInvitationEmail: jest.fn(),
}));
jest.mock("@/lib/organizations/organization-mail", () => ({
  notifyVerificationSubmitted: jest.fn(),
  notifyVerificationReviewed: jest.fn(),
}));
jest.mock("@/actions/admin/role-actions", () => ({
  isAdminOrManager: jest.fn(),
}));
jest.mock("@/actions/admin/database-actions", () => ({
  logAdminActivity: jest.fn(),
}));
jest.mock("@/actions/users/kyc-actions", () => ({
  issueReferralRewardOnKycApproval: jest.fn(),
}));

import { reviewOrganizationVerification } from "@/actions/admin/admin-organization-actions";
import { logAdminActivity } from "@/actions/admin/database-actions";
import { isAdminOrManager } from "@/actions/admin/role-actions";
import { createOrganizationVerification } from "@/actions/users/organization-actions";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";

const db = prisma as any;
const doc = (name: string) => `uploads/organizations/user-1/documents/${name}`;
const submission = {
  registrationDocKey: doc("cert.pdf"),
  statusReportDocKey: doc("status.pdf"),
  directorIdKeys: [doc("nin.pdf")],
};

beforeEach(() => {
  jest.clearAllMocks();
  (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
});

describe("createOrganizationVerification", () => {
  beforeEach(() => {
    db.organizationMember.findFirst.mockResolvedValue({
      role: "owner",
      organization: { id: "org-1", verificationStatus: "unverified" },
    });
    db.organization.updateMany.mockResolvedValue({ count: 1 });
  });

  it("stores private documents and marks the organisation pending", async () => {
    const result = await createOrganizationVerification(submission as any);

    expect(result.success).toBe(true);
    expect(db.organizationVerification.create).toHaveBeenCalled();
    expect(db.organization.updateMany).toHaveBeenCalledWith({
      where: {
        id: "org-1",
        verificationStatus: { notIn: ["pending", "approved"] },
      },
      data: { verificationStatus: "pending" },
    });
  });

  it("creates nothing when a review is already pending", async () => {
    db.organization.updateMany.mockResolvedValue({ count: 0 });

    const result = await createOrganizationVerification(submission as any);

    expect(result.success).toBe(false);
    expect(db.organizationVerification.create).not.toHaveBeenCalled();
  });

  it("refuses a document uploaded to the public images folder", async () => {
    const result = await createOrganizationVerification({
      ...submission,
      registrationDocKey: "uploads/organizations/user-1/images/cert.png",
    } as any);

    expect(result).toEqual({
      success: false,
      error: "Invalid document upload.",
    });
    expect(db.organizationVerification.create).not.toHaveBeenCalled();
  });
});

describe("reviewOrganizationVerification", () => {
  beforeEach(() => {
    (isAdminOrManager as jest.Mock).mockResolvedValue(true);
    db.organizationVerification.findUnique.mockResolvedValue({
      organizationId: "org-1",
      organization: { ownerId: "owner-1" },
    });
    db.organizationVerification.updateMany.mockResolvedValue({ count: 1 });
  });

  it("approves, verifies the owner and logs it", async () => {
    const result = await reviewOrganizationVerification({
      id: "v-1",
      decision: "approve",
    });

    expect(result.success).toBe(true);
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: "owner-1" },
      data: { isVerified: true },
    });
    expect(logAdminActivity).toHaveBeenCalledWith(
      "approve-organization",
      "user-1",
    );
  });

  it("changes nothing when another reviewer got there first", async () => {
    db.organizationVerification.updateMany.mockResolvedValue({ count: 0 });

    const result = await reviewOrganizationVerification({
      id: "v-1",
      decision: "approve",
    });

    expect(result.success).toBe(false);
    expect(db.organization.update).not.toHaveBeenCalled();
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("refuses non-reviewers", async () => {
    (isAdminOrManager as jest.Mock).mockResolvedValue(false);

    const result = await reviewOrganizationVerification({
      id: "v-1",
      decision: "approve",
    });

    expect(result.success).toBe(false);
    expect(db.organizationVerification.updateMany).not.toHaveBeenCalled();
  });
});
