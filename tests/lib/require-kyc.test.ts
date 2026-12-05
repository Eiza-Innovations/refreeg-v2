/**
 * @jest-environment node
 */
import { getCreationBlock, requireKycAndProfile } from "@/lib/auth/require-kyc";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import { organizationReviewSchema } from "@/lib/schemas/organization-review.schema";
import { organizationVerificationSchema } from "@/lib/schemas/organization-verification.schema";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    organizationMember: { findFirst: jest.fn() },
    kyc_verifications: { findFirst: jest.fn() },
  },
}));

const db = prisma as any;

const asMember = (verificationStatus: string, role = "member") => {
  db.user.findUnique.mockResolvedValue({ accountType: "organization" });
  db.organizationMember.findFirst.mockResolvedValue({
    role,
    organization: { verificationStatus },
  });
};

beforeEach(() => jest.clearAllMocks());

describe("organisation creation gate", () => {
  it.each(["owner", "admin", "member", "approver"])(
    "lets an approved organisation's %s create without individual KYC",
    async (role) => {
      asMember("approved", role);

      await expect(requireKycAndProfile("user-1")).resolves.toBeNull();
      expect(db.kyc_verifications.findFirst).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["pending", "kyc_pending"],
    ["rejected", "kyc_rejected"],
    ["unverified", "kyc_required"],
  ])("blocks a %s organisation", async (status, error) => {
    asMember(status, "owner");

    await expect(requireKycAndProfile("user-1")).resolves.toBe(
      `/dashboard/settings/kyc?error=${error}`,
    );
  });

  it("blocks viewers from creating but not from adding a bank account", async () => {
    asMember("approved", "viewer");

    await expect(getCreationBlock("user-1")).resolves.toMatchObject({
      redirectPath: "/dashboard/settings/kyc?error=org_viewer",
    });
    await expect(getOrganizationGate("user-1", "payout")).resolves.toEqual({
      isOrganization: true,
      block: null,
    });
  });

  it("sends an organisation account with no workspace to onboarding", async () => {
    db.user.findUnique.mockResolvedValue({ accountType: "organization" });
    db.organizationMember.findFirst.mockResolvedValue(null);

    await expect(requireKycAndProfile("user-1")).resolves.toBe("/onboarding");
  });

  it("leaves individual accounts on identity verification", async () => {
    db.user.findUnique.mockResolvedValue({ accountType: "individual" });
    db.kyc_verifications.findFirst.mockResolvedValue(null);

    await expect(requireKycAndProfile("user-1")).resolves.toBe(
      "/dashboard/settings/kyc?error=kyc_required",
    );
  });
});

describe("organisation schemas", () => {
  it("requires CAC certificate, CAC status report, and a director ID", () => {
    const missing = organizationVerificationSchema.safeParse({
      registrationDocKey: "",
      statusReportDocKey: "",
      directorIdKeys: [],
    });
    expect(missing.success).toBe(false);
  });

  it("requires a note to reject but not to approve", () => {
    expect(
      organizationReviewSchema.safeParse({ id: "1", decision: "reject" })
        .success,
    ).toBe(false);
    expect(
      organizationReviewSchema.safeParse({ id: "1", decision: "approve" })
        .success,
    ).toBe(true);
  });
});
