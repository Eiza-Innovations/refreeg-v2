import { appUrl } from "@/lib/app-url";
import { revalidatePath, revalidateTag } from "next/cache";
import { kycQueueCacheTag } from "@/lib/kyc-review";
import { prisma } from "@/lib/prisma";
import {
  extractCachedDecisionFields,
  fetchDiditDecision,
  parseDiditSessionId,
} from "@/lib/didit";
import { notOrganizationAccount } from "@/lib/organizations/membership";
import {
  sendKycSubmittedEmail,
  sendKycApprovedEmail,
  sendKycRejectedEmail,
  sendKycResubmittedEmail,
  sendKycSubmissionAdminNotification,
} from "@/services/mail";
import type {
  DiditWebhookProcessResult,
  DiditSyncRow,
  KycReviewNotificationParams,
  DiditOutcomeParams,
} from "@/types/kyc-types";
import { issueReferralRewardOnKycApproval } from "@/lib/rewards/kyc-referral";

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
  // `stale` marks an event for a session that is not the one stored on the
  // user's open attempt, so it must not touch that attempt.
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
    const openAttempt = await prisma.kyc_verifications.findFirst({
      where: {
        user_id: vendorData,
        document_type: "didit",
        status: { in: ["pending", "in_progress", "resubmitted"] },
      },
      orderBy: { created_at: "desc" },
    });
    const storedSession = parseDiditSessionId(openAttempt?.document_url);
    if (openAttempt && storedSession && storedSession !== sessionId) {
      return { kyc: null, isNewRecord: false, stale: true };
    }
    kyc = openAttempt;
  }

  if (kyc || !vendorData) {
    return { kyc, isNewRecord: false, stale: false };
  }

  const user = await prisma.user.findUnique({ where: { id: vendorData } });
  if (!user) {
    return { kyc: null, isNewRecord: false, stale: false };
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

  return { kyc: created, isNewRecord: true, stale: false };
}

/**
 * Emails every admin that a KYC is waiting. The expiring notification claim is
 * atomic, so a webhook and a status poll racing each other send one round, and
 * a round that reaches nobody is released so the next sync retries it.
 */
async function notifyAdminsOfReview(params: KycReviewNotificationParams) {
  const claimedAt = new Date();
  const claimed = await prisma.kyc_verifications.updateMany({
    where: {
      id: params.kycId,
      status: "pending",
      admin_notified_at: null,
      OR: [
        { admin_notification_claimed_at: null },
        {
          admin_notification_claimed_at: {
            lt: new Date(claimedAt.getTime() - 5 * 60_000),
          },
        },
      ],
    },
    data: { admin_notification_claimed_at: claimedAt },
  });
  if (claimed.count === 0) return;

  let delivered = false;
  try {
    const reviewUrl = `${appUrl()}/dashboard/admin/users/kyc/${params.userId}?from=needs-review`;
    const result = await sendKycSubmissionAdminNotification(
      params.userEmail,
      params.userName,
      params.userId,
      reviewUrl,
    );
    delivered = result.success && "sent" in result && result.sent > 0;
    if (delivered) {
      await prisma.kyc_verifications.updateMany({
        where: { id: params.kycId, admin_notification_claimed_at: claimedAt },
        data: {
          admin_notified_at: new Date(),
          admin_notification_claimed_at: null,
        },
      });
    }
    if (!delivered) {
      console.error("[Didit] Admin KYC review email reached nobody:", result);
    } else if ("failed" in result && result.failed) {
      console.error(
        `[Didit] Admin KYC review email failed for ${result.failed} admin(s)`,
      );
    }
  } finally {
    // Only release this claim: another review round may have started meanwhile.
    if (!delivered) {
      await prisma.kyc_verifications.updateMany({
        where: { id: params.kycId, admin_notification_claimed_at: claimedAt },
        data: { admin_notification_claimed_at: null },
      });
    }
  }
}

async function notifyDiditOutcome(params: DiditOutcomeParams) {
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

  const trimmedName = params.resolvedFullName?.trim() || "";
  const isPlaceholder =
    !trimmedName ||
    ["didit user", "user", "refreegerian"].includes(trimmedName.toLowerCase());

  const userName =
    (!isPlaceholder ? trimmedName : null) ||
    userProfile?.fullName ||
    (userProfile?.firstName && userProfile?.lastName
      ? `${userProfile.firstName} ${userProfile.lastName}`
      : userProfile?.firstName) ||
    userProfile?.displayName ||
    userProfile?.username ||
    "Refreegerian";
  const userEmail = userProfile?.email ?? "";

  if (params.isApproved) {
    try {
      await issueReferralRewardOnKycApproval(params.userId);
    } catch (err) {
      console.error("Referral reward error:", err);
    }
  }

  // Applicant emails. A missing address must not stop the admin emails below.
  try {
    if (userEmail) {
      if (params.isApproved) {
        await sendKycApprovedEmail(userEmail, userName);
      } else if (params.isRejected) {
        await sendKycRejectedEmail(userEmail, userName, params.rejectionReason);
      } else if (params.isResubmitted) {
        await sendKycResubmittedEmail(
          userEmail,
          userName,
          params.rejectionReason,
        );
      } else if (params.shouldNotifyPending) {
        await sendKycSubmittedEmail(userEmail, userName);
      }
    }
  } catch (emailError) {
    console.error(
      "Failed to send KYC user email, but DB was updated:",
      emailError,
    );
  }

  try {
    if (params.isRejected) {
      await sendKycSubmissionAdminNotification(
        userEmail,
        userName,
        params.userId,
        `${appUrl()}/dashboard/admin/users/kyc/${params.userId}?from=rejected`,
        { isRejected: true, rejectionReason: params.rejectionReason },
      );
    } else if (params.shouldNotifyPending) {
      await notifyAdminsOfReview({
        kycId: params.kycId,
        userId: params.userId,
        userEmail,
        userName,
      });
    }
  } catch (emailError) {
    console.error(
      "Failed to send KYC admin email, but DB was updated:",
      emailError,
    );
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

  if (
    body.webhook_type === "user.data.updated" ||
    body.webhook_type === "data.updated"
  ) {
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

  const { kyc, isNewRecord, stale } = await findOrCreateDiditKyc(
    sessionId,
    vendorData,
  );
  if (stale) {
    return {
      ok: true,
      statusCode: 200,
      body: { message: "Stale session ignored" },
    };
  }
  if (!kyc) {
    return {
      ok: false,
      statusCode: 404,
      body: { error: "KYC record not found and could not be created" },
    };
  }

  // An older attempt must not overwrite a newer one for the same user.
  if (!isNewRecord) {
    const newer = await prisma.kyc_verifications.findFirst({
      where: {
        user_id: kyc.user_id,
        document_type: "didit",
        id: { not: kyc.id },
        created_at: { gt: kyc.created_at ?? new Date(0) },
      },
      select: { id: true },
    });
    if (newer && newer.id !== kyc.id) {
      return {
        ok: true,
        statusCode: 200,
        body: { message: "Superseded session ignored" },
      };
    }
  }

  const lowerStatus = status?.toLowerCase() || "";
  if (kyc.status === "resubmitted" && !kyc.didit_resubmission_registered) {
    // Old decisions cannot undo an admin request until Didit acknowledges it.
    const registered = [
      "resubmitted",
      "not started",
      "in progress",
      "in_progress",
    ].includes(lowerStatus);
    if (registered) {
      await prisma.kyc_verifications.updateMany({
        where: {
          id: kyc.id,
          status: "resubmitted",
          updated_at: kyc.updated_at,
        },
        data: { didit_resubmission_registered: true },
      });
    }
    return {
      ok: true,
      statusCode: 200,
      body: {
        message: registered
          ? "Resubmission registered"
          : "Awaiting resubmission",
      },
    };
  }
  if (kyc.status === "resubmitted" && lowerStatus === "resubmitted") {
    return {
      ok: true,
      statusCode: 200,
      body: { message: "Awaiting resubmission" },
    };
  }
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
    revalidateTag(kycQueueCacheTag);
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
  // Whether this review round was already announced is decided atomically by
  // admin_notified_at (see notifyAdminsOfReview), not by the previous status:
  // a status poll can move a row to "pending" before the webhook arrives.
  const shouldNotifyPending = newStatus === "pending" && requiresManualReview;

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

  const cached = extractCachedDecisionFields(
    asRecord(webhookData.decision ?? body.decision ?? webhookData),
  );

  const applied = await prisma.$transaction(async (tx) => {
    const changed = await tx.kyc_verifications.updateMany({
      where: { id: kyc.id, status: kyc.status, updated_at: kyc.updated_at },
      data: {
        status: newStatus,
        updated_at: new Date(),
        // A new review round (after approve, reject or a resubmission request)
        // must email the admins again.
        ...(newStatus !== "pending" && {
          admin_notified_at: null,
          admin_notification_claimed_at: null,
        }),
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
    });
    if (changed.count === 0) return false;
    // An organisation's verified flag comes only from its company review.
    await tx.user.updateMany({
      where: {
        id: kyc.user_id,
        ...notOrganizationAccount,
      },
      data: { isVerified: isApproved },
    });
    return true;
  });
  if (!applied) {
    return {
      ok: true,
      statusCode: 200,
      body: { message: "Concurrent decision preserved" },
    };
  }

  await notifyDiditOutcome({
    kycId: kyc.id,
    userId: kyc.user_id,
    resolvedFullName: fullName,
    isApproved,
    isRejected,
    isResubmitted,
    shouldNotifyPending,
    rejectionReason,
  });

  try {
    revalidateTag(kycQueueCacheTag);
    revalidatePath("/", "layout");
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/settings", "layout");
  } catch (e) {
    console.error("Failed to revalidate paths:", e);
  }

  return { ok: true, statusCode: 200, body: { success: true } };
}

const WAITING_ON_APPLICANT = new Set([
  "not started",
  "in progress",
  "in_progress",
  "awaiting user",
]);

/**
 * Pulls one Didit session's current decision and runs it through the same
 * processor as the webhook. Safety net for a missed or delayed webhook: an
 * approval made in the Didit console lands here, and so does a review round
 * whose admin email never went out. Returns true when the row was processed.
 */
export async function syncDiditSessionForRow(
  row: DiditSyncRow,
): Promise<boolean> {
  const sessionId = parseDiditSessionId(row.document_url);
  if (!sessionId) return false;

  const decision = await fetchDiditDecision(sessionId);
  if (!decision) return false;

  const lower = (decision.status ?? "").toLowerCase();
  if (!lower) return false;

  if (row.status === "rejected" && lower !== "approved" && lower !== "verified")
    return false;

  if (row.status !== "resubmitted" && WAITING_ON_APPLICANT.has(lower)) {
    if (lower !== "awaiting user" && row.status === "pending") {
      const changed = await prisma.kyc_verifications.updateMany({
        where: { id: row.id, status: "pending" },
        data: { status: "in_progress" },
      });
      if (changed.count) revalidateTag(kycQueueCacheTag);
      return changed.count > 0;
    }
    return false;
  }
  const inReview = lower.includes("review") || lower === "pending";
  if (inReview && row.status === "pending" && row.admin_notified_at) {
    return false;
  }

  const result = await processDiditDecisionPayload({
    ...decision,
    session_id:
      (decision as Record<string, unknown>).session_id ??
      (decision as Record<string, unknown>).id ??
      sessionId,
    vendor_data:
      (decision as Record<string, unknown>).vendor_data ??
      (decision as Record<string, unknown>).vendorData ??
      row.user_id,
  });
  return result.ok;
}
