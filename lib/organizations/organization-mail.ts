import { getAdminEmails } from "@/actions/admin/role-actions";
import { prisma } from "@/lib/prisma";
import {
  findPrimaryMembership,
  MANAGER_ROLES,
} from "@/lib/organizations/membership";
import { appUrl } from "@/lib/email/announcement-content";
import { sendMail } from "@/services/mail";
import type { OrganizationMailContent } from "@/types/organization-types";

async function sendUpdate(
  recipients: (string | null | undefined)[],
  content: OrganizationMailContent,
) {
  const { subject, path, ...context } = content;
  const emails = [
    ...new Set(recipients.filter((email) => !!email)),
  ] as string[];
  await Promise.allSettled(
    emails.map((to) =>
      sendMail({
        to,
        subject,
        templateName: "organization-update",
        context: {
          ...context,
          ctaUrl: `${appUrl()}${path}`,
          currentYear: new Date().getFullYear(),
        },
      }),
    ),
  );
}

async function findOrganizationContacts(organizationId: string) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      name: true,
      adminEmail: true,
      owner: { select: { email: true } },
    },
  });
  return (
    organization && {
      name: organization.name,
      emails: [organization.adminEmail, organization.owner.email],
    }
  );
}

export async function notifyVerificationSubmitted(organizationId: string) {
  try {
    const organization = await findOrganizationContacts(organizationId);
    if (!organization) return;

    await sendUpdate(organization.emails, {
      subject: "We received your organisation documents - RefreeG",
      heading: "Your documents are under review",
      message: `We received the verification documents for ${organization.name}. Review takes about 2 working days.`,
      ctaLabel: "View status",
      path: "/dashboard/settings/kyc",
    });

    await sendUpdate(await getAdminEmails(), {
      subject: "Organisation verification needs review - RefreeG",
      heading: "New organisation verification",
      message: `${organization.name} submitted documents for review.`,
      ctaLabel: "Open review queue",
      path: "/dashboard/admin/organizations/verifications",
    });
  } catch (error) {
    console.error("[OrganizationMail] Submission notice failed:", error);
  }
}

export async function notifyVerificationReviewed(
  organizationId: string,
  approved: boolean,
  note: string | null,
) {
  try {
    const organization = await findOrganizationContacts(organizationId);
    if (!organization) return;

    await sendUpdate(organization.emails, {
      subject: approved
        ? "Your organisation is verified - RefreeG"
        : "Your organisation verification was not approved - RefreeG",
      heading: approved
        ? "Your organisation is verified"
        : "Verification not approved",
      message: approved
        ? `${organization.name} can now create campaigns and add a payout account.`
        : `We could not verify ${organization.name}. Fix the points below and resubmit.`,
      note,
      ctaLabel: approved ? "Go to dashboard" : "Resubmit documents",
      path: approved ? "/dashboard" : "/dashboard/settings/kyc",
    });
  } catch (error) {
    console.error("[OrganizationMail] Review notice failed:", error);
  }
}

/** Tells the owner and admins when a teammate creates something. */
export async function notifyManagersOfCreation(
  creatorId: string,
  kind: "campaign" | "petition",
  title: string,
) {
  try {
    const creator = await prisma.user.findUnique({
      where: { id: creatorId },
      select: { accountType: true, fullName: true, email: true },
    });
    if (creator?.accountType !== "organization") return;

    const membership = await findPrimaryMembership(creatorId);
    if (!membership || membership.role === "owner") return;

    const managers = await prisma.organizationMember.findMany({
      where: {
        organizationId: membership.organizationId,
        role: { in: MANAGER_ROLES },
        userId: { not: creatorId },
      },
      select: { user: { select: { email: true } } },
    });

    await sendUpdate(
      managers.map((manager) => manager.user.email),
      {
        subject: `New ${kind} from your team - RefreeG`,
        heading: `A teammate created a ${kind}`,
        message: `${creator.fullName || creator.email} created the ${kind} "${title}" for ${membership.organization.name}. It goes live after RefreeG approves it.`,
        ctaLabel: "Open dashboard",
        path: "/dashboard",
      },
    );
  } catch (error) {
    console.error("[OrganizationMail] Creation notice failed:", error);
  }
}
