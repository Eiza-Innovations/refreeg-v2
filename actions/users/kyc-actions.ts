"use server";

import { notOrganizationAccount } from "@/lib/organizations/membership";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import type {
  AdminKycDetail,
  AdminKycNeighbors,
  AdminKycQueueSnapshot,
  AdminKycRow,
  KycQueueItem,
  KycQueueTab,
  KycVerification,
  KycStatusCount,
} from "@/types/kyc-types";
import { logAdminActivity } from "@/lib/admin/activity-log";
import { isAdminOrManager } from "@/lib/auth/admin-auth";
import { getCurrentUser } from "./auth-actions";
import {
  sendKycApprovedEmail,
  sendKycRejectedEmail,
  sendKycReminderEmail,
  sendKycResubmittedEmail,
} from "@/services/mail";
import {
  buildResubmitNodes,
  compareKycRecord,
  fetchDiditDecision,
  parseDiditSessionId,
  pushDiditStatusUpdate,
  summarizeDecision,
  type DecisionSummary,
  type RecordCheckRow,
} from "@/lib/didit";
import {
  kycDecisionSchema,
  kycNeighborsSchema,
  kycUserIdSchema,
  resubmitKycSchema,
} from "@/lib/schemas/kyc-review.schema";
import {
  formatIdTypeLabel,
  statusInTab,
  kycQueueCacheTag,
} from "@/lib/kyc-review";
import { kycStatusTabs } from "@/lib/options/kyc-review.options";
import { issueReferralRewardOnKycApproval } from "@/lib/rewards/kyc-referral";
import { syncDiditSessionForRow } from "@/lib/didit-processing";

async function requireAdminUser() {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: "Not authenticated" };
  const isAuthorized = await isAdminOrManager(user.id);
  if (!isAuthorized) return { user: null, error: "Unauthorized" };
  return { user, error: null };
}

export async function getVerificationStatus(
  userId: string,
): Promise<{ status: KycVerification | null; error: string | null }> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: null, error: "Not authenticated" };
    if (user.id !== userId && !(await isAdminOrManager(user.id))) {
      return { status: null, error: "Unauthorized" };
    }

    const parsedId = kycUserIdSchema.safeParse({ userId });
    if (!parsedId.success) {
      return {
        status: null,
        error: parsedId.error.issues[0]?.message ?? "Invalid user id",
      };
    }

    let data = await prisma.kyc_verifications.findFirst({
      where: { user_id: userId },
      orderBy: { created_at: "desc" },
    });

    if (
      data?.document_type === "didit" &&
      ["pending", "in_progress", "resubmitted", "rejected"].includes(
        data.status,
      )
    ) {
      if (parseDiditSessionId(data.document_url)) {
        try {
          if (await syncDiditSessionForRow(data)) {
            const updated = await prisma.kyc_verifications.findUnique({
              where: { id: data.id },
            });
            if (updated) data = updated;
          }
        } catch (syncError) {
          console.error("[KYC Sync] Error syncing Didit session:", syncError);
        }
      } else if (data.status !== "resubmitted" && data.status !== "rejected") {
        data.status = "in_progress";
      }
    }

    if (data?.document_url) {
      if (data.document_type === "didit" && data.document_url.includes(":::")) {
        data.document_url =
          data.document_url.split(":::")[1] || data.document_url;
      }

      if (
        !data.document_url.startsWith("http") &&
        !data.document_url.startsWith("/api/s3/image")
      ) {
        (data as any).document_url =
          `/api/s3/image?key=${encodeURIComponent(data.document_url)}`;
      }
    }

    return { status: data as KycVerification | null, error: null };
  } catch (error) {
    console.error("Error getting verification status:", error);
    return {
      status: null,
      error: "Failed to get verification status",
    };
  }
}

async function syncDecisionToDidit(
  verification: {
    document_type: string;
    document_url: string | null;
  },
  status: "approved" | "rejected" | "pending",
  notes?: string,
): Promise<string> {
  if (status === "pending") return " (Didit session left unchanged)";
  if (verification.document_type !== "didit") return "";

  const sessionId = parseDiditSessionId(verification.document_url);
  if (!sessionId) return " (Didit not updated: no session id on this row)";

  const push = await pushDiditStatusUpdate(
    sessionId,
    status === "approved" ? "Approved" : "Declined",
    { comment: notes },
  );
  return push.ok
    ? " (Didit synced)"
    : ` (Didit not updated${push.error ? `: ${push.error}` : ""})`;
}

async function sendDecisionEmail(
  userId: string,
  fullName: string | null,
  status: "approved" | "rejected" | "pending",
  notes?: string,
) {
  if (status === "pending") return;
  try {
    const profile = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!profile?.email) return;

    if (status === "approved") {
      await sendKycApprovedEmail(profile.email, fullName || "User");
    } else {
      await sendKycRejectedEmail(
        profile.email,
        fullName || "User",
        notes ||
          "Your KYC verification was rejected. Please review and resubmit.",
      );
    }
  } catch (emailError) {
    console.error("Error sending KYC status email:", emailError);
  }
}

async function applyVerificationOutcome(userId: string, approved: boolean) {
  // An organisation's verified flag comes only from its company review.
  await prisma.user.updateMany({
    where: {
      id: userId,
      ...notOrganizationAccount,
    },
    data: { isVerified: approved },
  });

  if (!approved) return;
  try {
    await issueReferralRewardOnKycApproval(userId);
  } catch (referralError) {
    console.error(
      "[KYC] Referral reward failed after approval:",
      referralError,
    );
  }
}

export async function updateVerificationStatus(
  verificationId: string,
  status: "approved" | "rejected" | "pending",
  notes?: string,
): Promise<{ error: string | null; alreadyProcessed?: boolean }> {
  try {
    const { user, error } = await requireAdminUser();
    if (!user) return { error };

    const decision = kycDecisionSchema.safeParse({
      verificationId,
      status,
      notes,
    });
    if (!decision.success) {
      return {
        error: decision.error.issues[0]?.message ?? "Invalid decision request",
      };
    }

    const verification = await prisma.kyc_verifications.findUnique({
      where: { id: verificationId },
      select: {
        user_id: true,
        status: true,
        full_name: true,
        document_type: true,
        document_url: true,
      },
    });
    if (!verification) {
      return { error: "No verification record found for this id." };
    }

    if (verification.status === status) {
      return { error: null, alreadyProcessed: true };
    }

    const diditNote = await syncDecisionToDidit(verification, status, notes);

    const baseNotes =
      status === "pending"
        ? "Decision undone by admin; identity is back in review."
        : notes ||
          (status === "approved" ? "Approved by admin" : "Rejected by admin");

    const claimed = await prisma.kyc_verifications.updateMany({
      where: { id: verificationId, status: { not: status } },
      data: {
        status: status,
        verification_notes: `${baseNotes}${diditNote}`,
        updated_at: new Date(),
        ...(status !== "pending" && {
          admin_notified_at: null,
          admin_notification_claimed_at: null,
        }),
      },
    });
    if (claimed.count === 0) {
      return { error: null, alreadyProcessed: true };
    }

    await logAdminActivity(
      status === "approved"
        ? "approve-kyc"
        : status === "rejected"
          ? "reject-kyc"
          : "undo-kyc-decision",
      user.id,
    );

    void sendDecisionEmail(
      verification.user_id,
      verification.full_name,
      status,
      notes,
    );
    await applyVerificationOutcome(verification.user_id, status === "approved");

    revalidatePath("/dashboard/admin/users");
    revalidateTag(kycQueueCacheTag);
    revalidatePath("/dashboard/admin/users/kyc");
    revalidatePath("/dashboard/settings");
    return { error: null };
  } catch (error) {
    console.error("[KYC] Unhandled error in updateVerificationStatus:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : JSON.stringify(error) || "Failed to update status",
    };
  }
}

export async function sendKycReminderToUnverifiedUsers(): Promise<{
  sent: number;
  failed: number;
  skipped: number;
  error: string | null;
}> {
  try {
    const { user, error } = await requireAdminUser();
    if (!user) return { sent: 0, failed: 0, skipped: 0, error };

    const unverifiedProfiles = await prisma.user.findMany({
      where: {
        isVerified: false,
        email: { not: null },
        ...notOrganizationAccount,
      },
      select: { id: true, email: true, fullName: true },
    });

    if (!unverifiedProfiles || unverifiedProfiles.length === 0) {
      return { sent: 0, failed: 0, skipped: 0, error: null };
    }

    const activeKyc = await prisma.kyc_verifications.findMany({
      where: {
        status: { in: ["pending", "approved"] },
      },
      select: { user_id: true },
    });

    const activeUserIds = new Set(activeKyc.map((k) => k.user_id));

    const eligibleUsers = unverifiedProfiles.filter(
      (p) => p.email && !activeUserIds.has(p.id),
    );

    const skipped = unverifiedProfiles.length - eligibleUsers.length;

    if (eligibleUsers.length === 0) {
      return { sent: 0, failed: 0, skipped, error: null };
    }

    const results = await Promise.allSettled(
      eligibleUsers.map((profile) =>
        sendKycReminderEmail(
          profile.email as string,
          profile.fullName || "Refreegerian",
        ),
      ),
    );

    const sent = results.filter(
      (r) => r.status === "fulfilled" && (r.value as any)?.success !== false,
    ).length;
    const failed = results.length - sent;

    console.log(
      `[KYC Reminder] Emails dispatched. Sent: ${sent}, failed: ${failed}, skipped (already in progress): ${skipped}`,
    );

    await logAdminActivity("send-kyc-reminders", user.id);

    return { sent, failed, skipped, error: null };
  } catch (error) {
    console.error("[KYC Reminder] Unhandled error:", error);
    return {
      sent: 0,
      failed: 0,
      skipped: 0,
      error: "Couldn't send KYC reminders. Try again.",
    };
  }
}

const MAX_QUEUE_ROWS = 2000;

const EMPTY_COUNTS = Object.freeze({
  "needs-review": 0,
  "awaiting-applicant": 0,
  approved: 0,
  rejected: 0,
}) as Record<KycQueueTab, number>;

const loadAdminKycRows = unstable_cache(
  async (): Promise<AdminKycRow[]> => {
    return prisma.$queryRaw<AdminKycRow[]>(Prisma.sql`
    SELECT latest.id, latest.user_id, latest.status, latest.document_type,
      latest.id_type, latest.id_number, latest.checks_passed, latest.checks_total,
      latest.created_at, latest.full_name, p.email, p.full_name AS profile_name
    FROM (
      SELECT id, user_id, status, document_type, id_type, id_number,
        checks_passed, checks_total, created_at, full_name
      FROM (
        SELECT DISTINCT ON (user_id)
          id, user_id, status, document_type, id_type, id_number,
          checks_passed, checks_total, created_at, updated_at, full_name
        FROM kyc_verifications
        ORDER BY user_id, created_at DESC NULLS LAST, updated_at DESC NULLS LAST
      ) newest
      ORDER BY created_at DESC NULLS LAST
      LIMIT ${MAX_QUEUE_ROWS}
    ) latest
    LEFT JOIN profiles p ON p.id = latest.user_id
    ORDER BY latest.created_at DESC NULLS LAST
  `);
  },
  ["admin-kyc-rows"],
  { tags: [kycQueueCacheTag], revalidate: 30 },
);

const loadAdminKycStatusCounts = unstable_cache(
  async () => {
    return prisma.$queryRaw<KycStatusCount[]>(Prisma.sql`
    SELECT status, COUNT(*)::int AS count
    FROM (
      SELECT DISTINCT ON (user_id) user_id, status
      FROM kyc_verifications
      ORDER BY user_id, created_at DESC NULLS LAST, updated_at DESC NULLS LAST
    ) latest
    GROUP BY status
  `);
  },
  ["admin-kyc-status-counts"],
  { tags: [kycQueueCacheTag], revalidate: 30 },
);

export async function getAdminKycQueueSnapshot(): Promise<AdminKycQueueSnapshot> {
  try {
    const { user, error } = await requireAdminUser();
    if (!user)
      return { items: [], counts: EMPTY_COUNTS, nextReviewUserId: null, error };

    const [rows, statusCounts] = await Promise.all([
      loadAdminKycRows(),
      loadAdminKycStatusCounts(),
    ]);

    const counts = Object.fromEntries(
      kycStatusTabs.map((tab) => [
        tab.value,
        statusCounts
          .filter((row) => statusInTab(row.status, tab.value))
          .reduce((sum, row) => sum + row.count, 0),
      ]),
    ) as Record<KycQueueTab, number>;

    const items = rows.map((row) => {
      const rawIdType =
        row.document_type === "didit"
          ? row.id_type
          : row.document_type || row.id_type;
      return {
        id: row.id,
        userId: row.user_id,
        name: row.full_name || row.profile_name || "Unnamed applicant",
        email: row.email || "",
        status: row.status as KycQueueItem["status"],
        idLabel: formatIdTypeLabel(rawIdType),
        idType: rawIdType?.toLowerCase() ?? null,
        idNumber: row.id_number,
        checksPassed: row.checks_passed,
        checksTotal: row.checks_total,
        submittedAt: new Date(row.created_at ?? 0).toISOString(),
      };
    });

    const nextReviewUserId =
      rows.filter((row) => statusInTab(row.status, "needs-review")).pop()
        ?.user_id ?? null;

    return { items, counts, nextReviewUserId, error: null };
  } catch (error) {
    console.error("[KYC Admin] Queue query failed:", error);
    return {
      items: [],
      counts: EMPTY_COUNTS,
      nextReviewUserId: null,
      error:
        error instanceof Error ? error.message : "Failed to load the KYC queue",
    };
  }
}

export async function getAdminKycNeighbors(
  userId: string,
  tab?: string,
): Promise<AdminKycNeighbors> {
  try {
    const { user, error } = await requireAdminUser();
    if (!user) return { prevUserId: null, nextUserId: null, error };

    const parsedTab = kycNeighborsSchema.safeParse({ userId, tab });
    if (!parsedTab.success) {
      return {
        prevUserId: null,
        nextUserId: null,
        error: parsedTab.error.issues[0]?.message ?? "Invalid request",
      };
    }

    const rows = await loadAdminKycRows();
    const activeTab = parsedTab.data.tab ?? "needs-review";
    const ordered = rows.filter((row) => statusInTab(row.status, activeTab));

    const index = ordered.findIndex((row) => row.user_id === userId);
    return {
      prevUserId: index > 0 ? ordered[index - 1].user_id : null,
      nextUserId:
        index >= 0 && index < ordered.length - 1
          ? ordered[index + 1].user_id
          : null,
      error: null,
    };
  } catch (error) {
    console.error("[KYC Admin] Neighbor query failed:", error);
    return {
      prevUserId: null,
      nextUserId: null,
      error:
        error instanceof Error ? error.message : "Failed to load neighbors",
    };
  }
}

const EMPTY_DETAIL = {
  kyc: null,
  profile: null,
  decision: null,
  decisionError: null,
  attempts: 0,
  recordRows: [] as RecordCheckRow[],
  recordSource: null,
};

export async function getAdminKycDetail(
  userId: string,
): Promise<AdminKycDetail> {
  try {
    const { user, error } = await requireAdminUser();
    if (!user) return { ...EMPTY_DETAIL, error };

    const parsedId = kycUserIdSchema.safeParse({ userId });
    if (!parsedId.success) {
      return {
        ...EMPTY_DETAIL,
        error: parsedId.error.issues[0]?.message ?? "Invalid user id",
      };
    }

    const rawRow = await prisma.kyc_verifications.findFirst({
      where: { user_id: userId },
      orderBy: { created_at: "desc" },
    });
    if (!rawRow) {
      return { ...EMPTY_DETAIL, error: null };
    }

    const [synced, profileRow, attempts] = await Promise.all([
      getVerificationStatus(userId),
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          fullName: true,
          email: true,
          phone: true,
          createdAt: true,
        },
      }),
      prisma.kyc_verifications.count({ where: { user_id: userId } }),
    ]);

    const kyc: KycVerification | null = synced.status
      ? {
          ...synced.status,
          status: synced.status.status,
        }
      : {
          ...rawRow,
          status: rawRow.status as KycVerification["status"],
          verification_notes: rawRow.verification_notes ?? undefined,
          full_name: rawRow.full_name ?? undefined,
          dob: rawRow.dob ?? undefined,
          phone: rawRow.phone ?? undefined,
          address: rawRow.address ?? undefined,
          city: rawRow.city ?? undefined,
          state: rawRow.state ?? undefined,
          postal: rawRow.postal ?? undefined,
          country: rawRow.country ?? undefined,
          created_at: (rawRow.created_at ?? new Date(0)).toISOString(),
          updated_at: (rawRow.updated_at ?? new Date(0)).toISOString(),
        };

    const profile = profileRow
      ? {
          fullName: profileRow.fullName,
          email: profileRow.email,
          phone: profileRow.phone,
          createdAt: profileRow.createdAt?.toISOString() ?? null,
        }
      : null;

    let decision: DecisionSummary | null = null;
    let decisionError: string | null = null;
    let recordRows: RecordCheckRow[] = [];
    let recordSource: string | null = null;

    if (kyc.document_type === "didit") {
      const sessionId = parseDiditSessionId(rawRow.document_url);
      if (!sessionId) {
        decisionError = "No Didit session id is stored on this record.";
      } else {
        const decisionData = await fetchDiditDecision(sessionId);
        if (decisionData) {
          decision = summarizeDecision(decisionData);
          if (decision.recordCheck) {
            recordRows = decision.recordCheck.rows;
            recordSource = decision.recordCheck.source || "Didit verification";
          } else {
            recordRows = buildFallbackRecordRows(profile, decision);
            recordSource = "Didit verification";
          }
        } else {
          decisionError = "Didit did not respond for this session.";
        }
      }
    }

    if (recordRows.length === 0) {
      recordRows = buildSubmittedOnlyRows(kyc);
      recordSource = recordSource ?? "Submitted details";
    }

    return {
      kyc,
      profile,
      decision,
      decisionError,
      attempts,
      recordRows,
      recordSource,
      error: null,
    };
  } catch (error) {
    console.error("[KYC Admin] Detail query failed:", error);
    return {
      ...EMPTY_DETAIL,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load the KYC review",
    };
  }
}

function buildFallbackRecordRows(
  profile: { fullName: string | null } | null,
  decision: DecisionSummary,
): RecordCheckRow[] {
  const row = {
    field: "Full name",
    submitted: profile?.fullName ?? null,
    official: decision.extracted.fullName,
    result: compareKycRecord(profile?.fullName, decision.extracted.fullName),
  };
  return row.submitted || row.official ? [row] : [];
}

function buildSubmittedOnlyRows(kyc: KycVerification): RecordCheckRow[] {
  return Object.entries({
    "Full name": kyc.full_name,
    "Date of birth": kyc.dob,
    Phone: kyc.phone,
    Address: kyc.address,
    City: kyc.city,
    State: kyc.state,
    Country: kyc.country,
  })
    .filter(([, submitted]) => submitted)
    .map(([field, submitted]) => ({
      field,
      submitted: submitted ?? null,
      official: null,
      result: "unknown" as const,
    }));
}

async function syncResubmissionToDidit(
  kyc: { document_type: string; document_url: string | null },
  redo: string[],
  message: string,
): Promise<{ diditSynced: boolean; note: string }> {
  if (kyc.document_type !== "didit") return { diditSynced: false, note: "" };

  const sessionId = parseDiditSessionId(kyc.document_url);
  if (!sessionId) {
    return { diditSynced: false, note: " (No Didit session id on this row)" };
  }

  const decisionData = await fetchDiditDecision(sessionId);
  const nodes = buildResubmitNodes(decisionData, redo);
  if (nodes.length === 0) {
    return {
      diditSynced: false,
      note: " (Didit node ids unavailable; the applicant starts a new verification session)",
    };
  }

  const push = await pushDiditStatusUpdate(sessionId, "Resubmitted", {
    comment: message,
    nodesToResubmit: nodes,
  });
  return push.ok
    ? { diditSynced: true, note: "" }
    : {
        diditSynced: false,
        note: ` (Didit resubmission not applied${push.error ? `: ${push.error}` : ""})`,
      };
}

async function sendResubmissionEmail(
  userId: string,
  kycName: string | null,
  message: string,
) {
  try {
    const profile = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        fullName: true,
        firstName: true,
        lastName: true,
        displayName: true,
        username: true,
      },
    });
    if (!profile?.email) return;

    const name =
      profile.fullName ||
      (profile.firstName && profile.lastName
        ? `${profile.firstName} ${profile.lastName}`
        : null) ||
      profile.firstName ||
      profile.displayName ||
      profile.username ||
      kycName ||
      "Refreegerian";

    await sendKycResubmittedEmail(profile.email, name, message);
  } catch (emailError) {
    console.error("[KYC] Resubmission email failed:", emailError);
  }
}

export async function resubmitKycRequest(input: {
  verificationId: string;
  redo: string[];
  message: string;
}): Promise<{ error: string | null; diditSynced: boolean }> {
  try {
    const { user, error } = await requireAdminUser();
    if (!user) return { error, diditSynced: false };

    const parsed = resubmitKycSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error:
          parsed.error.issues[0]?.message ?? "Invalid resubmission request",
        diditSynced: false,
      };
    }

    const kyc = await prisma.kyc_verifications.findUnique({
      where: { id: parsed.data.verificationId },
    });
    if (!kyc) {
      return {
        error: "No verification record found for this id.",
        diditSynced: false,
      };
    }

    const { diditSynced, note } = await syncResubmissionToDidit(
      kyc,
      parsed.data.redo,
      parsed.data.message,
    );

    await prisma.kyc_verifications.update({
      where: { id: kyc.id },
      data: {
        status: "resubmitted",
        didit_resubmission_registered: false,
        verification_notes: `Resubmission requested by admin: ${parsed.data.message}${note}`,
        updated_at: new Date(),
        admin_notified_at: null,
        admin_notification_claimed_at: null,
      },
    });

    await sendResubmissionEmail(
      kyc.user_id,
      kyc.full_name,
      parsed.data.message,
    );

    await logAdminActivity("request-kyc-resubmit", user.id);
    revalidateTag(kycQueueCacheTag);
    revalidatePath("/dashboard/admin/users/kyc");
    revalidatePath(`/dashboard/admin/users/kyc/${kyc.user_id}`);
    return { error: null, diditSynced };
  } catch (error) {
    console.error("[KYC] Unhandled error in resubmitKycRequest:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Failed to send the resubmission request",
      diditSynced: false,
    };
  }
}
