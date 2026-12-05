import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { extractCachedDecisionFields } from "@/lib/didit";
import { notOrganizationAccount } from "@/lib/organizations/membership";
import {
  sendKycSubmittedEmail,
  sendKycApprovedEmail,
  sendKycRejectedEmail,
  sendKycResubmittedEmail,
  sendKycSubmissionAdminNotification,
} from "@/services/mail";
import type { DiditWebhookProcessResult } from "@/types/kyc-types";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pickString(
  source: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const val = source[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val;
    }
  }
  return undefined;
}

async function findOrCreateDiditKyc(sessionId: string, vendorData?: string) {
  let kyc = await prisma.kyc_verifications.findFirst({
    where: {
      document_type: "didit",
      OR: [
        { document_url: sessionId },
        { document_url: { startsWith: `${sessionId}:::` } },
      ],
    },
    orderBy: { created_at: "desc" },
  });

  if (!kyc && vendorData) {
    kyc = await prisma.kyc_verifications.findFirst({
      where: {
        user_id: vendorData,
        document_type: "didit",
        status: { in: ["pending", "in_progress", "resubmitted"] },
      },
      orderBy: { created_at: "desc" },
    });
  }

  if (kyc || !vendorData) {
    return { kyc, isNewRecord: false };
  }

  const user = await prisma.user.findUnique({ where: { id: vendorData } });
  if (!user) {
    return { kyc: null, isNewRecord: false };
  }

  const resolvedName =
    user.fullName ||
    (user.firstName && user.lastName
      ? `${user.firstName} ${user.lastName}`
      : user.firstName) ||
    user.displayName ||
    user.username ||
    "Refreegerian";

  const created = await prisma.kyc_verifications.create({
    data: {
      user_id: user.id,
      document_type: "didit",
      document_url: sessionId,
      status: "pending",
      verification_notes: "Automated verification processed via Didit webhook",
      full_name: resolvedName,
    },
  });

  return { kyc: created, isNewRecord: true };
}

async function notifyDiditOutcome(params: {
  userId: string;
  resolvedFullName: string | null;
  isApproved: boolean;
  isRejected: boolean;
  isResubmitted: boolean;
  shouldNotifyPending: boolean;
  rejectionReason: string;
}) {
  const userProfile = await prisma.user.findUnique({
    where: { id: params.userId },
    select: {
      email: true,
      fullName: true,
      firstName: true,
      lastName: true,
      displayName: true,
      username: true,
    },
  });

  if (!userProfile?.email) return;

  const trimmedName = params.resolvedFullName?.trim() || "";
  const isPlaceholder =
    !trimmedName ||
    ["didit user", "user", "refreegerian"].includes(trimmedName.toLowerCase());

  const userName =
    (!isPlaceholder ? trimmedName : null) ||
    userProfile.fullName ||
    (userProfile.firstName && userProfile.lastName
      ? `${userProfile.firstName} ${userProfile.lastName}`
      : userProfile.firstName) ||
    userProfile.displayName ||
    userProfile.username ||
    "Refreegerian";

  try {
    if (params.isApproved) {
      await sendKycApprovedEmail(userProfile.email, userName);
      try {
        const { issueReferralRewardOnKycApproval } =
          await import("@/actions/users/kyc-actions");
        await issueReferralRewardOnKycApproval(params.userId);
      } catch (err) {
        console.error("Referral reward error:", err);
      }
    } else if (params.isRejected) {
      await sendKycRejectedEmail(
        userProfile.email,
        userName,
        params.rejectionReason,
      );
      await sendKycSubmissionAdminNotification(
        userProfile.email,
        userName,
        params.userId,
        "https://verification.didit.me/admin",
        { isRejected: true, rejectionReason: params.rejectionReason },
      );
    } else if (params.isResubmitted) {
      await sendKycResubmittedEmail(
        userProfile.email,
        userName,
        params.rejectionReason,
      );
    } else if (params.shouldNotifyPending) {
      await sendKycSubmittedEmail(userProfile.email, userName);
      await sendKycSubmissionAdminNotification(
        userProfile.email,
        userName,
        params.userId,
        "https://verification.didit.me/admin",
      );
    }
  } catch (emailError) {
    console.error("Failed to send KYC emails, but DB was updated:", emailError);
  }
}

/**
 * Shared processor for Didit webhook payloads and server-side decision syncs.
 */
export async function processDiditDecisionPayload(
  rawPayload: unknown,
): Promise<DiditWebhookProcessResult> {
  const body = asRecord(rawPayload);
  const webhookData = asRecord(body.data ?? body);

  if (body.webhook_type === "user.data.updated") {
    return { ok: true, statusCode: 200, body: { received: true } };
  }

  const sessionId =
    pickString(body, "session_id", "id", "session") ??
    pickString(webhookData, "id", "session_id");
  const status =
    pickString(body, "status") ?? pickString(webhookData, "status");
  const vendorData =
    pickString(body, "vendor_data", "vendorData") ??
    pickString(webhookData, "vendor_data", "vendorData");

  if (!sessionId) {
    console.error(
      "[Didit Webhook] Missing session_id in payload with keys:",
      Object.keys(body).join(", "),
    );
    return {
      ok: false,
      statusCode: 400,
      body: { error: "Missing session_id" },
    };
  }

  const { kyc, isNewRecord } = await findOrCreateDiditKyc(
    sessionId,
    vendorData,
  );
  if (!kyc) {
    return {
      ok: false,
      statusCode: 404,
      body: { error: "KYC record not found and could not be created" },
    };
  }

  const lowerStatus = status?.toLowerCase() || "";
  const isApproved = lowerStatus === "approved" || lowerStatus === "verified";
  const isManualOverride = kyc.status === "rejected" && isApproved;

  if (
    kyc.status !== "pending" &&
    kyc.status !== "in_progress" &&
    kyc.status !== "resubmitted" &&
    !isManualOverride &&
    !isNewRecord
  ) {
    return {
      ok: true,
      statusCode: 200,
      body: { message: "Already processed" },
    };
  }

  const isRejected = lowerStatus === "declined" || lowerStatus === "rejected";
  const isResubmitted = lowerStatus === "resubmitted";
  const isExpired = lowerStatus === "expired" || lowerStatus === "abandoned";
  const isInProgress =
    lowerStatus === "not started" ||
    lowerStatus === "in progress" ||
    lowerStatus === "in_progress";

  if (isExpired && (kyc.status === "pending" || kyc.status === "in_progress")) {
    console.log(
      `[Didit] Deleting expired/abandoned session for user ${kyc.user_id}`,
    );
    await prisma.kyc_verifications.delete({ where: { id: kyc.id } });
    return {
      ok: true,
      statusCode: 200,
      body: { success: true, message: "Expired session cleared" },
    };
  }

  const rejectionReason =
    pickString(body, "decision_reason", "reason", "message") ??
    "Your document or selfie did not meet our verification requirements.";

  let newStatus = "pending";
  if (isInProgress) newStatus = "in_progress";
  if (isApproved) newStatus = "approved";
  if (isRejected) newStatus = "rejected";
  if (isResubmitted) newStatus = "resubmitted";

  const requiresManualReview =
    lowerStatus.includes("review") || lowerStatus === "pending";
  const shouldNotifyPending =
    newStatus === "pending" &&
    requiresManualReview &&
    (isNewRecord || kyc.status !== "pending");

  const dob =
    pickString(webhookData, "date_of_birth", "dob") ??
    pickString(body, "date_of_birth", "dob");
  const address =
    pickString(webhookData, "address") ?? pickString(body, "address");
  const city = pickString(webhookData, "city") ?? pickString(body, "city");
  const state =
    pickString(webhookData, "state", "region") ??
    pickString(body, "state", "region");
  const country =
    pickString(webhookData, "country") ?? pickString(body, "country");
  const postal =
    pickString(webhookData, "postal_code", "zip") ??
    pickString(body, "postal_code", "zip");
  const phone = pickString(webhookData, "phone") ?? pickString(body, "phone");
  const firstName =
    pickString(webhookData, "first_name") ?? pickString(body, "first_name");
  const lastName =
    pickString(webhookData, "last_name") ?? pickString(body, "last_name");

  let fullName = kyc.full_name;
  if (firstName && lastName) {
    fullName = `${firstName} ${lastName}`;
  } else {
    const explicitFullName =
      pickString(webhookData, "full_name") ?? pickString(body, "full_name");
    if (explicitFullName) fullName = explicitFullName;
  }

  const cached = extractCachedDecisionFields(webhookData);

  await prisma.$transaction([
    prisma.kyc_verifications.update({
      where: { id: kyc.id },
      data: {
        status: newStatus,
        updated_at: new Date(),
        verification_notes: `Automated Didit result: ${status}${isRejected || isResubmitted ? ` - ${rejectionReason}` : ""}`,
        ...(cached.faceMatchScore != null && {
          face_match_score: cached.faceMatchScore,
        }),
        ...(cached.idType && { id_type: cached.idType }),
        ...(cached.idNumber && { id_number: cached.idNumber }),
        ...(cached.checksTotal != null && { checks_total: cached.checksTotal }),
        ...(cached.checksPassed != null && {
          checks_passed: cached.checksPassed,
        }),
        ...(fullName && fullName !== "Didit User" && { full_name: fullName }),
        ...(dob && { dob }),
        ...(address && { address }),
        ...(city && { city }),
        ...(state && { state }),
        ...(country && { country }),
        ...(postal && { postal }),
        ...(phone && { phone }),
      },
    }),
    // An organisation's verified flag comes only from its company review.
    prisma.user.updateMany({
      where: {
        id: kyc.user_id,
        ...notOrganizationAccount,
      },
      data: { isVerified: isApproved },
    }),
  ]);

  await notifyDiditOutcome({
    userId: kyc.user_id,
    resolvedFullName: fullName,
    isApproved,
    isRejected,
    isResubmitted,
    shouldNotifyPending,
    rejectionReason,
  });

  try {
    revalidatePath("/", "layout");
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/settings", "layout");
  } catch (e) {
    console.error("Failed to revalidate paths:", e);
  }

  return { ok: true, statusCode: 200, body: { success: true } };
}
