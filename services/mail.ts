// Server only. Never add "use server" here: it would let any browser send mail
// to any address. Browser requests go through actions/mail.
import nodemailer from "nodemailer";
import { headers } from "next/headers";
import { getClientIp } from "@/lib/api/client-ip";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/actions/users/auth-actions";
import { getProfile } from "@/actions/users/profile-actions";
import { isTemplateEnabled } from "@/lib/email/triggers";
import { renderTemplate } from "@/lib/email/render-template";
import { isWishlistSeasonActive } from "@/lib/wishlist/season";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === "true",

  pool: true,
  maxConnections: 3,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },

  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
});

// Sender identity policy: one table decides who sends what.
// - noreply@: one-way system alerts (codes, reset links, security alerts).

//   footer points to hello@ for anyone who needs help.
// - support@: product and account mail a customer might answer (money,

// - hello@: general communication (welcome, organization invitations).
// refreegcorrespondence@gmail.com is for grants and service admin only and
import type {
  AdminActionCodeEmail,
  EizaSupplyRequestedEmail,
} from "@/types/eiza-supply-types";

const SENDERS = {
  noreply: process.env.EMAIL_FROM_NOREPLY || "noreply@refreeg.com",
  support: process.env.EMAIL_FROM_SUPPORT || "support@refreeg.com",
  hello: process.env.EMAIL_FROM_HELLO || "hello@refreeg.com",
  announcements: `"Salim from RefreeG" <${process.env.EMAIL_FROM_HELLO || "hello@refreeg.com"}>`,
} as const;

type SenderKey = keyof typeof SENDERS;

// Template name -> sender; anything not listed sends as support@.

// noreply@; the footer points at hello@ for anyone who needs help.
const SENDER_BY_TEMPLATE: Partial<Record<string, SenderKey>> = {
  "otp-verification": "noreply",
  "admin-action-code": "noreply",
  "eiza-supply-requested": "noreply",
  "password-reset": "noreply",
  "email-change-confirm": "noreply",
  "login-notification": "noreply",
  "bank-account-added": "noreply",
  "donation-received": "noreply",
  "cause-donation-receipt": "noreply",
  "wishlist-contribution-received": "noreply",
  "wishlist-item-funded": "noreply",
  "wishlist-gift-receipt": "noreply",
  "wishlist-gift-claim": "noreply",
  "welcome-email": "hello",
  announcement: "announcements",
  "organization-invitation": "hello",
};

function senderFor(templateName: string): string {
  return SENDERS[SENDER_BY_TEMPLATE[templateName] ?? "support"];
}

interface SendMailOptions {
  to: string;
  subject: string;
  templateName: string;
  context: Record<string, unknown>;
  from?: string;
  cc?: string[];
  bcc?: string[];
  /** Plain-text part; mail clients and spam filters prefer having one. */
  text?: string;
  /** Extra mail headers, such as List-Unsubscribe. */
  mailHeaders?: Record<string, string>;
  /** How long to wait for the mail server. Callers that already answered the browser can allow more. */
  timeoutMs?: number;
}

const DEFAULT_SEND_TIMEOUT_MS = 10_000;

export async function sendMail({
  to,
  subject,
  templateName,
  context,
  from,
  cc,
  bcc,
  text,
  mailHeaders,
  timeoutMs = DEFAULT_SEND_TIMEOUT_MS,
}: SendMailOptions) {
  try {
    if (!(await isTemplateEnabled(templateName))) {
      return { success: true, skipped: true };
    }

    const html = renderTemplate(templateName, context);
    const resolvedFrom = from ?? senderFor(templateName);

    let timeout: NodeJS.Timeout | undefined;
    const info = (await Promise.race([
      transporter.sendMail({
        from: resolvedFrom,
        to,
        cc,
        bcc,
        subject,
        html,
        text,
        headers: mailHeaders,
      }),
      new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("SMTP Timeout")),
          timeoutMs,
        );
      }),
    ]).finally(() => clearTimeout(timeout))) as any;

    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error("[MailService] Failed to send email:", error);
    return { success: false, error };
  }
}

export async function sendOtpEmail(
  context: {
    email: string;
    userName: string;
    otpCode: string;
  },
  options: { timeoutMs?: number } = {},
) {
  const currentYear = new Date().getFullYear();

  return sendMail({
    to: context.email,
    subject: "Your RefreeG Verification Code",
    templateName: "otp-verification",
    context: {
      userName: context.userName,
      otpCode: context.otpCode,
      currentYear,
    },
    timeoutMs: options.timeoutMs,
  });
}

export async function sendWishlistGiftClaimEmail(context: {
  email: string;
  code: string;
}) {
  return sendMail({
    to: context.email,
    subject: "Confirm your guest wishlist gifts",
    templateName: "wishlist-gift-claim",
    context: { code: context.code },
    text: `Your RefreeG guest gift claim code is ${context.code}. It expires in 10 minutes. Enter it in My giving. Ignore this email if you did not request it.`,
  });
}

export async function sendOrganizationInvitationEmail(context: {
  email: string;
  inviterName: string;
  organizationName: string;
  role: string;
  invitationUrl: string;
}) {
  return sendMail({
    to: context.email,
    subject: `You're invited to join ${context.organizationName} on RefreeG`,
    templateName: "organization-invitation",
    context: { ...context, currentYear: new Date().getFullYear() },
  });
}

export async function sendPasswordResetEmail(
  context: {
    email: string;
    resetUrl: string;
  },
  options: { timeoutMs?: number } = {},
) {
  const currentYear = new Date().getFullYear();

  return sendMail({
    to: context.email,
    subject: "Reset Your RefreeG Password",
    templateName: "password-reset",
    context: {
      resetUrl: context.resetUrl,
      currentYear,
    },
    timeoutMs: options.timeoutMs,
  });
}

export async function sendEmailChangeConfirmEmail(context: {
  email: string;
  userName: string;
  newEmail: string;
  confirmUrl: string;
}) {
  return sendMail({
    to: context.email,
    subject: "Confirm your new RefreeG email",
    templateName: "email-change-confirm",
    context: {
      userName: context.userName,
      newEmail: context.newEmail,
      confirmUrl: context.confirmUrl,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendCauseUnderReviewEmail(context: {
  causeName: string;
  reviewTimeframe?: string;
  dashboardUrl?: string;
  userEmail?: string;
  userName?: string;
}) {
  let email = context.userEmail;
  let name = context.userName;

  if (!email) {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "User not found" };
    }
    const profile = await getProfile(user.id);
    email = profile?.email || "";
    name = profile?.full_name || "User";
  }

  const currentYear = new Date().getFullYear();

  return sendMail({
    to: email || "",
    subject: "Your Cause is Under Review",
    templateName: "cause-under-review",
    context: {
      ...context,
      userName: name || "User",
      organizationName: "RefreeG",
      reviewTimeframe: context.reviewTimeframe || "3-5 business days",
      dashboardUrl: context.dashboardUrl,
      currentYear,
    },
  });
}

export async function sendPetitionUnderReviewEmail(context: {
  petitionName: string;
  reviewTimeframe?: string;
  userEmail?: string;
  userName?: string;
}) {
  let email = context.userEmail;
  let name = context.userName;

  if (!email) {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "User not found" };
    }
    const profile = await getProfile(user.id);
    email = profile?.email || "";
    name = profile?.full_name || "User";
  }

  const currentYear = new Date().getFullYear();

  return sendMail({
    to: email || "",
    subject: "Your Petition is Under Review",
    templateName: "petition-under-review",
    context: {
      ...context,
      userName: name || "User",
      organizationName: "RefreeG",
      reviewTimeframe: context.reviewTimeframe || "3-5 business days",
      currentYear,
    },
  });
}

export async function sendPetitionApprovedEmailForUser(
  userId: string,
  context: { petitionName: string },
) {
  const profile = await getProfile(userId);
  if (!profile?.email) throw new Error("Recipient email not found");

  const petitionLink =
    "https://www.refreeg.com/dashboard/petitions?status=approved";

  return sendMail({
    to: profile.email,
    subject: "Your Petition Has Been Approved ✅",
    templateName: "petition-approved",
    context: {
      ...context,
      userName: profile.full_name || "User",
      organizationName: "RefreeG",
      petitionLink,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendPetitionRejectedEmailForUser(
  userId: string,
  context: { petitionName: string; rejectionReason?: string },
) {
  const profile = await getProfile(userId);
  if (!profile?.email) throw new Error("Recipient email not found");

  const petitionResubmitLink =
    "https://www.refreeg.com/dashboard/petitions?status=rejected";

  return sendMail({
    to: profile.email,
    subject: "Update on Your Petition ❌",
    templateName: "petition-rejected",
    context: {
      ...context,
      userName: profile.full_name || "User",
      organizationName: "RefreeG",
      petitionResubmitLink,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendBankAccountAddedEmail(context: {
  bankName: string;
  accountNumber: string;
  accountName: string;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "User not found" };
  }
  const profile = await getProfile(user.id);
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: profile?.email || "",
    subject: "Did You Just Add a Bank Account to RefreeG? 🏦",
    templateName: "bank-account-added",
    context: {
      ...context,
      userName: profile?.full_name || "Refreegerian",
      currentYear,
    },
  });
}

function formatBrandUserName(name?: string | null): string {
  const trimmed = name?.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === "didit user" ||
    trimmed.toLowerCase() === "user" ||
    trimmed.toLowerCase() === "null" ||
    trimmed.toLowerCase() === "undefined"
  ) {
    return "Refreegerian";
  }
  return trimmed;
}

export async function sendKycSubmittedEmail(
  userEmail: string,
  userName: string,
) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: userEmail,
    subject: "KYC Verification Submitted - RefreeG",
    templateName: "kyc-submitted",
    context: {
      userName: formatBrandUserName(userName),
      organizationName: "RefreeG",
      reviewTimeframe: "3-5 business days",
      dashboardUrl: "https://www.refreeg.com/dashboard/settings?tab=kyc",
      currentYear,
    },
  });
}

export async function sendKycApprovedEmail(
  userEmail: string,
  userName: string,
) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: userEmail,
    subject: "KYC Verification Approved - RefreeG",
    templateName: "kyc-approved",
    context: {
      userName: formatBrandUserName(userName),
      organizationName: "RefreeG",
      createCauseUrl: "https://www.refreeg.com/dashboard/settings?tab=kyc",
      currentYear,
    },
  });
}

export async function sendKycRejectedEmail(
  userEmail: string,
  userName: string,
  rejectionReason: string,
) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: userEmail,
    subject: "KYC Verification Update - RefreeG",
    templateName: "kyc-rejected",
    context: {
      userName: formatBrandUserName(userName),
      organizationName: "RefreeG",
      rejectionReason,
      kycResubmitLink: "https://www.refreeg.com/dashboard/settings?tab=kyc",
      currentYear,
    },
  });
}

export async function sendKycResubmittedEmail(
  userEmail: string,
  userName: string,
  resubmitReason: string,
) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: userEmail,
    subject: "Action Required: KYC Verification Update - RefreeG",
    templateName: "kyc-resubmitted",
    context: {
      userName: formatBrandUserName(userName),
      organizationName: "RefreeG",
      resubmitReason,
      kycResubmitLink: "https://www.refreeg.com/dashboard/settings?tab=kyc",
      currentYear,
    },
  });
}

export async function sendCauseRejectedEmailForUser(
  userId: string,
  context: {
    causeName: string;
    rejectionReason?: string;
    dashboardUrl: string;
  },
) {
  const profile = await getProfile(userId);
  if (!profile?.email) throw new Error("Recipient email not found");

  return sendMail({
    to: profile.email,
    subject: "Update on Your Campaign ❌",
    templateName: "cause-rejected",
    context: {
      ...context,
      userName: formatBrandUserName(profile.full_name),
      organizationName: "RefreeG",
      causeResubmitLink: context.dashboardUrl,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendCauseSubmissionAdminNotification(
  userName: string,
  userEmail: string,
  causeTitle: string,
  reviewUrl: string,
) {
  const { getAdminEmails } = await import("@/lib/auth/admin-auth");
  const adminEmails = await getAdminEmails();

  if (adminEmails.length === 0) {
    return { success: false, error: "No admin emails found" };
  }

  const currentYear = new Date().getFullYear();

  const emailPromises = adminEmails.map((email: string) =>
    sendMail({
      to: email,
      subject: "New Cause Submission Requires Review - RefreeG",
      templateName: "cause-submission-admin-notification",
      context: {
        adminName: "Admin",
        userName,
        userEmail,
        causeTitle,
        reviewUrl,
        organizationName: "RefreeG",
        currentYear,
      },
    }),
  );

  try {
    const results = await Promise.allSettled(emailPromises);
    const successful = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    return {
      success: successful > 0,
      sent: successful,
      failed,
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to send notifications",
    };
  }
}

export async function sendPetitionSubmissionAdminNotification(
  userName: string,
  userEmail: string,
  petitionTitle: string,
  reviewUrl: string,
) {
  const { getAdminEmails } = await import("@/lib/auth/admin-auth");
  const adminEmails = await getAdminEmails();

  if (adminEmails.length === 0) {
    return { success: false, error: "No admin emails found" };
  }

  const currentYear = new Date().getFullYear();

  const emailPromises = adminEmails.map((email: string) =>
    sendMail({
      to: email,
      subject: "New Petition Submission Requires Review - RefreeG",
      templateName: "petition-submission-admin-notification",
      context: {
        adminName: "Admin",
        userName,
        userEmail,
        petitionTitle,
        reviewUrl,
        organizationName: "RefreeG",
        currentYear,
      },
    }),
  );

  try {
    const results = await Promise.allSettled(emailPromises);
    const successful = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    return {
      success: successful > 0,
      sent: successful,
      failed,
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to send notifications",
    };
  }
}

export async function sendLoginNotificationEmail(context: {
  device?: string;
  loginTime?: string;
  email?: string;
  userName?: string;
}) {
  let profileEmail = context.email || "";
  let profileName = context.userName || "User";

  if (!profileEmail) {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "User not found" };
    }
    const profile = await getProfile(user.id);
    profileEmail = profile?.email || "";
    profileName = profile?.full_name || "User";
  }

  const currentYear = new Date().getFullYear();

  let ipAddress = "Unknown IP";
  try {
    const headersList = await headers();

    let detectedIp = getClientIp(headersList) || "Unknown IP";

    if (detectedIp === "::1" || detectedIp === "127.0.0.1") {
      detectedIp = `${detectedIp} (Localhost)`;
    }

    ipAddress = detectedIp;
  } catch {}

  return sendMail({
    to: profileEmail,
    subject: "New Login Notification",
    templateName: "login-notification",
    context: {
      userName: profileName,
      loginTime: context.loginTime || new Date().toLocaleString(),
      device: context.device || "Unknown Device",
      ipAddress,
      currentYear,
    },
  });
}

export async function sendCauseEditedEmail({
  causeName,
  reviewTimeframe = "3-5 business days",
  dashboardUrl,
}: {
  causeName: string;
  reviewTimeframe?: string;
  dashboardUrl?: string;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "User not found" };
  }
  const profile = await getProfile(user.id);
  const currentYear = new Date().getFullYear();

  return sendMail({
    to: profile?.email || "",
    subject: "Cause Edited - Under Review",
    templateName: "cause-edited",
    context: {
      userName: profile?.full_name || "User",
      causeName,
      reviewTimeframe,
      dashboardUrl,
      currentYear,
    },
  });
}

export async function sendPledgeConfirmationEmail({
  to,
  userName,
  causeTitle,
  amount,
  reminderDate,
  donateUrl,
}: {
  to: string;
  userName: string;
  causeTitle: string;
  amount: number;
  reminderDate: string;
  donateUrl: string;
}) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to,
    subject: `Your pledge to "${causeTitle}" is confirmed 🤝`,
    templateName: "pledge-confirmation",
    context: {
      userName,
      causeTitle,
      amount: amount.toLocaleString(),
      reminderDate,
      donateUrl,
      currentYear,
    },
  });
}

export async function sendPledgeReminderEmail({
  to,
  userName,
  causeTitle,
  amount,
  reminderDate,
  donateUrl,
}: {
  to: string;
  userName: string;
  causeTitle: string;
  amount: number;
  reminderDate: string;
  donateUrl: string;
}) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to,
    subject: `⏰ Reminder: Your pledge to "${causeTitle}" is due today`,
    templateName: "pledge-reminder",
    context: {
      userName,
      causeTitle,
      amount: amount.toLocaleString(),
      reminderDate,
      donateUrl,
      currentYear,
    },
  });
}

export async function sendMilestoneEmail({
  to,
  causeTitle,
  causeUrl,
  milestone,
}: {
  to: string;
  causeTitle: string;
  causeUrl: string;
  milestone: 50 | 100;
}) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to,
    subject:
      milestone === 100
        ? `Goal Achieved! 🎉 "${causeTitle}" is 100% funded`
        : `Halfway there! 🚀 "${causeTitle}" reached 50%`,
    templateName: `milestone-${milestone}`,
    context: {
      causeTitle,
      causeUrl,
      currentYear,
    },
  });
}

export async function sendCampaignExpiringEmail({
  to,
  causeTitle,
  causeUrl,
  amountRaised,
  goalAmount,
  percent,
}: {
  to: string;
  causeTitle: string;
  causeUrl: string;
  amountRaised: number;
  goalAmount: number;
  percent: number;
}) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to,
    subject: `⏳ 48 hours left: Support "${causeTitle}"`,
    templateName: "campaign-expiring",
    context: {
      causeTitle,
      causeUrl,
      amountRaised: amountRaised.toLocaleString(),
      goalAmount: goalAmount.toLocaleString(),
      percent,
      currentYear,
    },
  });
}

export const sendTestEmail = async (email: string) => {
  return sendMail({
    to: email,
    subject: "Test Email",
    templateName: "login-notification",
    context: {
      userName: "Test User",
      loginTime: new Date().toLocaleString(),
      device: "Test Device",
      ipAddress: "Test IP",
    },
  });
};

export async function sendIncompleteCauseSetupEmail(context: {
  continueUrl: string;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "User not found" };
  }
  const profile = await getProfile(user.id);
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: profile?.email || "",
    subject: "Don't let your cause stop halfway 🌱",
    templateName: "incomplete-cause-setup",
    context: {
      ...context,
      userName: profile?.full_name || "User",
      currentYear,
      continueUrl: context.continueUrl,
    },
  });
}

export async function sendIncompleteKycVerificationEmail(context: {
  continueUrl: string;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "User not found" };
  }
  const profile = await getProfile(user.id);
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: profile?.email || "",
    subject: "One more step to finish setting up your account ✅",
    templateName: "incomplete-kyc",
    context: {
      ...context,
      userName: profile?.full_name || "User",
      currentYear,
    },
  });
}

export async function sendIncompletePetitionDraftEmail(context: {
  continueUrl: string;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "User not found" };
  }
  const profile = await getProfile(user.id);
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: profile?.email || "",
    subject: "Your petition is waiting for you to finish it ✍️",
    templateName: "incomplete-petition",
    context: {
      ...context,
      userName: profile?.full_name || "User",
      currentYear,
      continueUrl: context.continueUrl,
    },
  });
}

export async function sendUnfinishedDonationEmail(context: {
  causeName: string;
  continueUrl: string;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "User not found" };
  }
  const profile = await getProfile(user.id);
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: profile?.email || "",
    subject: `You were almost done supporting ${context.causeName} ❤️`,
    templateName: "unfinished-donation",
    context: {
      ...context,
      userName: profile?.full_name || "there",
      currentYear,
      continueUrl: context.continueUrl,
    },
  });
}

export async function sendWelcomeEmailToUser(
  userEmail: string,
  userName: string,
  profileSetupUrl: string,
) {
  return sendMail({
    to: userEmail,
    subject: "Welcome to RefreeG 🌍 Let's get you started",
    templateName: "welcome-email",
    context: {
      userName,
      profileSetupUrl,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendNewSignatureNotificationEmail(
  creatorEmail: string,
  creatorName: string,
  petitionName: string,
  petitionUrl: string,
  signerName: string,
  message?: string,
) {
  return sendMail({
    to: creatorEmail,
    subject: `New signature for "${petitionName}"! 🎉`,
    templateName: "new-signature",
    context: {
      creatorName,
      petitionName,
      petitionUrl,
      signerName,
      message: message || "No message provided",
      hasMessage: !!message,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendPetitionGoalReachedEmail(
  creatorEmail: string,
  creatorName: string,
  petitionName: string,
  petitionUrl: string,
  totalSignatures: number,
  goalAmount: number,
) {
  return sendMail({
    to: creatorEmail,
    subject: `🎉 Your petition "${petitionName}" has reached its goal!`,
    templateName: "petition-goal-reached",
    context: {
      creatorName,
      petitionName,
      petitionUrl,
      totalSignatures,
      goalAmount,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendKycSubmissionAdminNotification(
  userEmail: string,
  userName: string,
  userId: string,
  kycReviewUrl: string,
  options?: {
    isRejected?: boolean;
    rejectionReason?: string;
  },
) {
  const { getAdminEmails } = await import("@/lib/auth/admin-auth");
  const adminEmails = Array.from(
    new Set(
      (await getAdminEmails())
        .map((email: string) => email.trim())
        .filter(Boolean),
    ),
  );

  if (adminEmails.length === 0) {
    console.error("[KYC] No admin emails found; review email not sent");
    return {
      success: false,
      sent: 0,
      failed: 0,
      error: "No admin emails found",
    };
  }

  const isRejected = options?.isRejected ?? false;
  const subject = isRejected
    ? "KYC Verification Declined: Action Required - RefreeG"
    : "New KYC Submission Requires Review - RefreeG";

  try {
    // sendMail reports failure as { success: false } instead of throwing, so
    // allSettled alone would count every failed send as delivered.
    const results = await Promise.all(
      adminEmails.map(async (email: string) => {
        const result = await sendMail({
          to: email,
          subject,
          templateName: "kyc-submission-admin-notification",
          context: {
            adminName: "Admin",
            userName,
            userEmail: userEmail || "No email on file",
            userId,
            kycReviewUrl,
            organizationName: "RefreeG",
            currentYear: new Date().getFullYear(),
            isRejected,
            rejectionReason: options?.rejectionReason,
          },
          timeoutMs: 10_000,
        });
        if (!result.success) {
          console.error(`[KYC] Admin email to ${email} failed:`, result.error);
        }
        return result.success && !("skipped" in result && result.skipped);
      }),
    );

    const sent = results.filter(Boolean).length;
    const failed = results.length - sent;
    return { success: sent > 0, sent, failed };
  } catch (error) {
    console.error("Error sending KYC admin notifications:", error);
    return {
      success: false,
      sent: 0,
      failed: adminEmails.length,
      error:
        error instanceof Error ? error.message : "Failed to send notifications",
    };
  }
}

export async function sendKycReminderEmail(
  userEmail: string,
  userName: string,
) {
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: userEmail,
    subject:
      "🔐 Your RefreeG account isn't verified yet. Here's why it matters",
    templateName: "kyc-reminder",
    context: {
      userName,
      kycUrl: "https://www.refreeg.com/dashboard/settings?tab=kyc",
      currentYear,
    },
  });
}

export async function sendDonationReceivedEmail({
  to,
  ownerName,
  donorName,
  causeTitle,
  amount,
  causeUrl,
  amountRaised,
  goalAmount,
}: {
  to: string;
  ownerName: string;
  donorName: string;
  causeTitle: string;
  amount: number;
  causeUrl: string;
  amountRaised?: number;
  goalAmount?: number;
}) {
  const currentYear = new Date().getFullYear();
  const showProgress =
    typeof amountRaised === "number" &&
    typeof goalAmount === "number" &&
    goalAmount > 0;
  const percent = showProgress
    ? Math.min(Math.round(((amountRaised ?? 0) / (goalAmount ?? 1)) * 100), 100)
    : 0;

  return sendMail({
    to,
    subject: `💙 You just received a donation for "${causeTitle}"!`,
    templateName: "donation-received",
    context: {
      ownerName,
      donorName,
      causeTitle,
      amount: amount.toLocaleString(),
      causeUrl,
      showProgress,
      amountRaised: amountRaised?.toLocaleString() ?? "0",
      goalAmount: goalAmount?.toLocaleString() ?? "0",
      percent,
      currentYear,
    },
  });
}

export async function sendWishlistContributionEmail(params: {
  to: string;
  ownerName: string;
  giverName: string;
  wishlistTitle: string;
  itemName: string;
  amount: number;
  wishlistUrl: string;
  giftNote?: string | null;
  splits?: { itemName: string; amount: number }[];
  /** Creator payout after the 5% commission — shown when the gift carried commission. */
  creatorNet?: number;
  /** RefreeG commission deducted from this gift. */
  commission?: number;
}) {
  const note = params.giftNote?.trim() || "";
  const formattedSplits =
    params.splits && params.splits.length > 1
      ? params.splits.map((part) => ({
          itemName: part.itemName,
          amount: Number(part.amount).toLocaleString(),
        }))
      : null;

  return sendMail({
    to: params.to,
    subject: `${params.giverName} contributed towards "${params.itemName}" on your wishlist`,
    templateName: "wishlist-contribution-received",
    context: {
      ownerName: params.ownerName || "there",
      giverName: params.giverName || "Someone",
      wishlistTitle: params.wishlistTitle,
      itemName: params.itemName,
      amount: Number(params.amount).toLocaleString(),
      wishlistUrl: params.wishlistUrl,
      showNote: Boolean(note),
      giftNote: note,
      splits: formattedSplits,
      showCommission:
        params.commission != null &&
        params.commission > 0 &&
        params.creatorNet != null,
      commission:
        params.commission != null ? params.commission.toLocaleString() : "0",
      creatorNet:
        params.creatorNet != null ? params.creatorNet.toLocaleString() : "0",
    },
  });
}

export async function sendWishlistItemFundedEmail({
  to,
  ownerName,
  wishlistTitle,
  itemName,
  amount,
  wishlistUrl,
  netAmount,
  commission,
}: {
  to: string;
  ownerName: string;
  wishlistTitle: string;
  itemName: string;
  amount: number;
  wishlistUrl: string;
  /** Creator payout for this item after the 5% commission. */
  netAmount?: number;
  /** RefreeG commission deducted from this item's gross. */
  commission?: number;
}) {
  return sendMail({
    to,
    subject: `🎉 "${itemName}" is fully funded!`,
    templateName: "wishlist-item-funded",
    context: {
      ownerName,
      wishlistTitle,
      itemName,
      amount: amount.toLocaleString(),
      wishlistUrl,
      showCommission: commission != null && commission > 0 && netAmount != null,
      commission: commission != null ? commission.toLocaleString() : "0",
      netAmount: netAmount != null ? netAmount.toLocaleString() : "0",
      seasonal: isWishlistSeasonActive(),
      currentYear: new Date().getFullYear(),
    },
  });
}

// Receipts go from noreply@: the giver already has the context, and a reply
// thread belongs on support@, which every receipt footer points to.
export async function sendWishlistGiftReceiptEmail({
  to,
  giverName,
  wishlistTitle,
  itemName,
  amount,
  wishlistUrl,
  reference,
  giftNote,
  isAnonymous,
  splits,
}: {
  to: string;
  giverName: string | null;
  wishlistTitle: string;
  itemName: string;
  amount: number;
  wishlistUrl: string;
  reference?: string | null;
  giftNote?: string | null;
  isAnonymous?: boolean;
  /** Overflow gifting: how one charge was shared across wishlist items. */
  splits?: { itemName: string; amount: number }[];
}) {
  const note = giftNote?.trim();
  return sendMail({
    to,
    subject: `💙 Your gift to "${wishlistTitle}" went through`,
    templateName: "wishlist-gift-receipt",
    context: {
      giverName: giverName?.trim() || "there",
      wishlistTitle,
      itemName,
      amount: amount.toLocaleString(),
      wishlistUrl,
      reference: reference?.trim() || null,
      showNote: Boolean(note),
      giftNote: note,
      isAnonymous: Boolean(isAnonymous),
      showSplits: Boolean(splits && splits.length > 1),
      splits: (splits ?? []).map((part) => ({
        itemName: part.itemName,
        amount: part.amount.toLocaleString(),
      })),
      seasonal: isWishlistSeasonActive(),
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendWishlistGiftReminderEmail(context: {
  email: string;
  giverName: string;
  itemName: string;
  wishlistTitle: string;
  wishlistUrl: string;
  attemptedAt: string;
}) {
  const attemptedAt = new Date(context.attemptedAt);
  if (Number.isNaN(attemptedAt.getTime())) {
    return { success: false, error: "Invalid reminder attempt time" };
  }

  const completedSince = await prisma.wishlist_contributions.count({
    where: {
      email: context.email,
      status: "completed",
      created_at: { gt: attemptedAt },
    },
  });
  if (completedSince > 0) {
    return { success: true, skipped: true };
  }

  return sendMail({
    to: context.email,
    subject: `You didn't finish your gift to "${context.wishlistTitle}" 🎁`,
    templateName: "wishlist-gift-reminder",
    context: {
      giverName: context.giverName?.trim() || "there",
      itemName: context.itemName,
      wishlistTitle: context.wishlistTitle,
      wishlistUrl: context.wishlistUrl,
      currentYear: new Date().getFullYear(),
    },
  });
}

// gift receipt. Sends from noreply@ per the sender table; the template
// footer routes any problem to support@.
export async function sendCauseDonationReceiptEmail({
  to,
  donorName,
  causeTitle,
  amount,
  causeUrl,
  reference,
  donorMessage,
  isAnonymous,
}: {
  to: string;
  donorName: string | null;
  causeTitle: string;
  amount: number;
  causeUrl: string;
  reference?: string | null;
  donorMessage?: string | null;
  isAnonymous?: boolean;
}) {
  const message = donorMessage?.trim();
  return sendMail({
    to,
    subject: `💙 Your donation to "${causeTitle}" went through`,
    templateName: "cause-donation-receipt",
    context: {
      donorName: donorName?.trim() || "there",
      causeTitle,
      amount: amount.toLocaleString(),
      causeUrl,
      reference: reference?.trim() || null,
      showMessage: Boolean(message),
      donorMessage: message,
      isAnonymous: Boolean(isAnonymous),
      currentYear: new Date().getFullYear(),
    },
  });
}

const COMMENT_EXCERPT_MAX_LENGTH = 200;

export async function sendNewCommentEmail({
  to,
  ownerName,
  commenterName,
  causeTitle,
  commentText,
  causeUrl,
}: {
  to: string;
  ownerName: string;
  commenterName: string;
  causeTitle: string;
  commentText: string;
  causeUrl: string;
}) {
  const currentYear = new Date().getFullYear();
  const commentExcerpt =
    commentText.length > COMMENT_EXCERPT_MAX_LENGTH
      ? `${commentText.slice(0, COMMENT_EXCERPT_MAX_LENGTH)}…`
      : commentText;

  return sendMail({
    to,
    subject: `💬 New comment on "${causeTitle}"`,
    templateName: "new-comment",
    context: {
      ownerName,
      commenterName,
      causeTitle,
      commentExcerpt,
      causeUrl,
      currentYear,
    },
  });
}

function formatMilestones(milestones: number[]): string {
  return [...new Set(milestones)]
    .sort((a, b) => a - b)
    .map((m) => `${m}%`)
    .join(", ");
}

export async function sendProofUpdateRequiredEmail(params: {
  to: string;
  userName: string;
  causeTitle: string;
  causeUrl: string;
  milestones: number[];
  deadline: string;
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: params.to,
    subject: `Action required: fund-use update for "${params.causeTitle}"`,
    templateName: "proof-update-required",
    context: {
      userName: params.userName,
      causeTitle: params.causeTitle,
      milestones: formatMilestones(params.milestones),
      deadline: params.deadline,
      dashboardUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com"}/dashboard/causes`,
      currentYear,
    },
  });
}

export async function sendProofUpdateReminderEmail(params: {
  to: string;
  userName: string;
  causeTitle: string;
  milestone: number;
  deadline: string;
  dashboardUrl: string;
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: params.to,
    subject: `Reminder: your ${params.milestone}% update for "${params.causeTitle}" is due soon`,
    templateName: "proof-update-reminder",
    context: {
      userName: params.userName,
      causeTitle: params.causeTitle,
      milestone: `${params.milestone}%`,
      deadline: params.deadline,
      dashboardUrl: params.dashboardUrl,
      currentYear,
    },
  });
}

export async function sendProofCausePausedEmail(params: {
  to: string;
  userName: string;
  causeTitle: string;
  dashboardUrl: string;
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: params.to,
    subject: `"${params.causeTitle}" has been paused`,
    templateName: "proof-cause-paused",
    context: {
      userName: params.userName,
      causeTitle: params.causeTitle,
      dashboardUrl: params.dashboardUrl,
      currentYear,
    },
  });
}

export async function sendProofUpdateApprovedEmail(params: {
  to: string;
  userName: string;
  causeTitle: string;
  causeUrl: string;
  pauseLifted: boolean;
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: params.to,
    subject: `Your update for "${params.causeTitle}" is approved`,
    templateName: "proof-update-approved",
    context: {
      userName: params.userName,
      causeTitle: params.causeTitle,
      causeUrl: params.causeUrl,
      pauseLine: params.pauseLifted
        ? "Your campaign has been restored. It's live and visible again!"
        : "Your donors can now see it on your campaign page.",
      currentYear,
    },
  });
}

export async function sendReceiptInfoRequestedEmail(params: {
  to: string;
  userName: string;
  causeTitle: string;
  receiptLabel: string;
  reason: string;
  message: string;
  replyBy: Date;
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: params.to,
    subject: `We need more information about receipt ${params.receiptLabel}`,
    templateName: "receipt-info-requested",
    context: {
      userName: params.userName,
      causeTitle: params.causeTitle,
      receiptLabel: params.receiptLabel,
      reason: params.reason,
      message: params.message,
      replyBy: params.replyBy.toLocaleDateString("en-NG", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
      dashboardUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com"}/dashboard/causes`,
      currentYear,
    },
  });
}

export async function sendProofUpdateRejectedEmail(params: {
  to: string;
  userName: string;
  causeTitle: string;
  rejectionReason: string;
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: params.to,
    subject: `Your update for "${params.causeTitle}" needs changes`,
    templateName: "proof-update-rejected",
    context: {
      userName: params.userName,
      causeTitle: params.causeTitle,
      rejectionReason:
        params.rejectionReason ||
        "The update didn't clearly show how the funds were used.",
      dashboardUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com"}/dashboard/causes`,
      currentYear,
    },
  });
}

/**
 * "recovered image only" causes (see prisma/schema/cause.prisma
 * `reconstruction_note`) never got a real title back: don't print that
 * placeholder string to the campaign owner as if it were their title.
 */
function isPlaceholderCauseTitle(title: string): boolean {
  return /^untitled campaign\b/i.test(title.trim());
}

export async function sendCauseRecoveredEmail(params: {
  to: string;
  userName?: string;
  causeTitle: string;
  causeImage?: string | null;
  causeRaised: number;
  causeGoal: number;
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  const titleIsPlaceholder = isPlaceholderCauseTitle(params.causeTitle);
  return sendMail({
    to: params.to,
    subject: "Important: your RefreeG campaign",
    templateName: "cause-recovered",
    context: {
      userName: params.userName || "there",
      recipientEmail: params.to,
      causeTitle: titleIsPlaceholder
        ? "A campaign linked to this account"
        : params.causeTitle,
      titleIsPlaceholder,
      causeImage: params.causeImage || "",
      causeRaised: params.causeRaised.toLocaleString(),
      causeGoal: params.causeGoal.toLocaleString(),
      signInUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com"}/auth/signin`,
      currentYear,
    },
  });
}

export async function sendProofUpdatePublishedEmail(params: {
  to: string;
  causeTitle: string;
  causeUrl: string;
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  return sendMail({
    to: params.to,
    subject: `New verified update on "${params.causeTitle}"`,
    templateName: "proof-update-published",
    context: {
      causeTitle: params.causeTitle,
      causeUrl: params.causeUrl,
      currentYear,
    },
  });
}

export async function sendPartnerCreditsIssuedEmail(params: {
  to: string;
  partnerName: string;
  amount: number;
  expiresAt: Date;
  kind: "initial_grant" | "top_up";
}) {
  if (!params.to) return;
  const currentYear = new Date().getFullYear();
  const amountFormatted = `₦${params.amount.toLocaleString("en-NG")}`;
  const expiresAtLabel = params.expiresAt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const headline =
    params.kind === "initial_grant"
      ? `${params.partnerName} is now a RefreeG partner`
      : `Your partner credit top-up is live`;

  return sendMail({
    to: params.to,
    subject:
      params.kind === "initial_grant"
        ? `You're invited: ${amountFormatted} in RefreeG Partner Credits`
        : `${amountFormatted} Partner Credits added to ${params.partnerName}`,
    templateName: "partner-credits-issued",
    context: {
      headline,
      partnerName: params.partnerName,
      contactEmail: params.to,
      amountFormatted,
      expiresAtLabel,
      dashboardUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com"}/dashboard/partner-credits`,
      currentYear,
    },
  });
}

export async function sendCampaignRemovedDonorEmail(params: {
  bcc: string[];
  causeTitle: string;
  reasonLabel: string;
  refundLine: string;
}) {
  if (params.bcc.length === 0) return;
  return sendMail({
    to: SENDERS.support,
    bcc: params.bcc,
    subject: `"${params.causeTitle}" was removed from RefreeG`,
    templateName: "campaign-removed-donor",
    context: {
      causeTitle: params.causeTitle,
      reasonLabel: params.reasonLabel,
      refundLine: params.refundLine,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendAdminActionCodeEmail(context: AdminActionCodeEmail) {
  return sendMail({
    to: context.email,
    subject: "Your EIZA supply approval code",
    templateName: "admin-action-code",
    context: {
      userName: context.userName,
      otpCode: context.code,
      currentYear: new Date().getFullYear(),
    },
  });
}

export async function sendEizaSupplyRequestedEmail(
  context: EizaSupplyRequestedEmail,
) {
  return sendMail({
    to: context.email,
    subject: `${context.requesterName} asked you to approve an EIZA ${context.action}`,
    templateName: "eiza-supply-requested",
    context: {
      ...context,
      reviewUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com"}/dashboard/admin/eiza`,
      currentYear: new Date().getFullYear(),
    },
  });
}
