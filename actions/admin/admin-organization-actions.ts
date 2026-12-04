"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { logAdminActivity } from "./database-actions";
import { issueReferralRewardOnKycApproval } from "@/actions/users/kyc-actions";
import { notifyVerificationReviewed } from "@/lib/organizations/organization-mail";
import { organizationReviewSchema } from "@/lib/schemas/organization-review.schema";
import type { OrganizationReviewInput } from "@/lib/schemas/organization-review.schema";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { isAdminOrManager } from "./role-actions";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("You must be signed in.");
  const hasPermission = await isAdminOrManager(session.user.id);
  if (!hasPermission) {
    throw new Error("Unauthorized: Admin or Manager role required");
  }
  return session.user;
}

export async function getOrganizationVerificationQueue() {
  try {
    await requireAdmin();
    const submissions = await prisma.organizationVerification.findMany({
      where: { status: "pending" },
      include: {
        organization: {
          select: {
            name: true,
            registrationNumber: true,
            adminEmail: true,
            country: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return {
      success: true as const,
      submissions: submissions.map((submission) => ({
        id: submission.id,
        organizationName: submission.organization.name,
        registrationNumber: submission.organization.registrationNumber || "",
        adminEmail: submission.organization.adminEmail,
        country: submission.organization.country || "",
        registrationDocKey: submission.registrationDocKey,
        statusReportDocKey: submission.statusReportDocKey,
        memartDocKey: submission.memartDocKey,
        scumlDocKey: submission.scumlDocKey,
        tinDocKey: submission.tinDocKey,
        addressProofDocKey: submission.addressProofDocKey,
        directorIdKeys: submission.directorIdKeys,
        submittedAt: submission.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    return {
      success: false as const,
      submissions: [],
      error:
        error instanceof Error
          ? error.message
          : "Unable to load the verification queue.",
    };
  }
}

export async function reviewOrganizationVerification(
  input: OrganizationReviewInput,
) {
  try {
    const admin = await requireAdmin();
    const parsed = organizationReviewSchema.safeParse(input);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message);
    }
    const { id, decision, note } = parsed.data;
    const submission = await prisma.organizationVerification.findUnique({
      where: { id },
      include: {
        organization: { select: { ownerId: true } },
      },
    });
    if (!submission) {
      throw new Error("Verification submission not found.");
    }
    const approved = decision === "approve";
    const status = approved ? "approved" : "rejected";
    const { ownerId } = submission.organization;

    await prisma.$transaction(async (tx) => {
      // Conditional claim, so two reviewers cannot both decide.
      const claimed = await tx.organizationVerification.updateMany({
        where: { id, status: "pending" },
        data: {
          status,
          note: note || null,
          reviewedById: admin.id,
          reviewedAt: new Date(),
        },
      });
      if (!claimed.count) {
        throw new Error("This submission was already reviewed.");
      }
      await tx.organization.update({
        where: { id: submission.organizationId },
        data: { verificationStatus: status },
      });
      await tx.user.update({
        where: { id: ownerId },
        data: { isVerified: approved },
      });
    });

    await logAdminActivity(
      approved ? "approve-organization" : "reject-organization",
      admin.id,
    );
    after(async () => {
      await notifyVerificationReviewed(
        submission.organizationId,
        approved,
        note || null,
      );
      if (approved) {
        await issueReferralRewardOnKycApproval(ownerId).catch((error) =>
          console.error("[Organization] Referral reward failed:", error),
        );
      }
    });

    revalidatePath("/dashboard/admin/organizations/verifications");
    revalidatePath("/organization/verification");
    revalidatePath("/dashboard/settings/kyc");
    revalidatePath("/onboarding");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Unable to review the submission.",
    };
  }
}
