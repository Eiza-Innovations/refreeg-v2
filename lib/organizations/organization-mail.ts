import { prisma } from "@/lib/prisma";
import { sendMail } from "@/services/mail";

const appUrl = (path: string) =>
  `${(
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "")}${path}`;

async function sendUpdate(
  recipients: (string | null | undefined)[],
  content: {
    subject: string;
    heading: string;
    message: string;
    note?: string | null;
    ctaLabel: string;
    path: string;
  },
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
          ctaUrl: appUrl(path),
          currentYear: new Date().getFullYear(),
        },
      }),
    ),
  );
}

function findOrganizationContacts(organizationId: string) {
  return prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      name: true,
      adminEmail: true,
      owner: { select: { email: true } },
    },
  });
}

export async function notifyVerificationSubmitted(organizationId: string) {
  try {
    const organization = await findOrganizationContacts(organizationId);
    if (!organization) return;

    await sendUpdate([organization.adminEmail, organization.owner.email], {
      subject: "We received your organisation documents - RefreeG",
      heading: "Your documents are under review",
      message: `We received the verification documents for ${organization.name}. Review takes about 2 working days.`,
      ctaLabel: "View status",
      path: "/dashboard/settings/kyc",
    });

    const admins = await prisma.role.findMany({
      where: { role: "admin" },
      select: { user_id: true },
    });
    const reviewers = await prisma.user.findMany({
      where: { id: { in: admins.map((admin) => admin.user_id) } },
      select: { email: true },
    });
    await sendUpdate(
      reviewers.map((reviewer) => reviewer.email),
      {
        subject: "Organisation verification needs review - RefreeG",
        heading: "New organisation verification",
        message: `${organization.name} submitted documents for review.`,
        ctaLabel: "Open review queue",
        path: "/dashboard/admin/organizations/verifications",
      },
    );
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

    await sendUpdate([organization.adminEmail, organization.owner.email], {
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

    const membership = await prisma.organizationMember.findFirst({
      where: { userId: creatorId },
      select: {
        role: true,
        organizationId: true,
        organization: { select: { name: true } },
      },
      orderBy: { joinedAt: "asc" },
    });
    if (!membership || membership.role === "owner") return;

    const managers = await prisma.organizationMember.findMany({
      where: {
        organizationId: membership.organizationId,
        role: { in: ["owner", "admin"] },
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
