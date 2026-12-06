"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { isAdminOrManager } from "@/lib/auth/admin-auth";
import { approveCause, rejectCause } from "@/lib/causes/review-cause";
import { DISCOVER_CACHE_TAG } from "@/lib/causes/discover-constants";
import {
  CauseDeleteBlockedError,
  removeCause,
} from "@/lib/causes/remove-cause";
import type {
  Cause,
  CauseEditWithProfile,
  CauseTrustMetricsInput,
} from "@/types";
import { getCurrentUser } from "../users/auth-actions";

async function requireAdminOrManager(message = "Unauthorized") {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not authenticated");
  if (!(await isAdminOrManager(user.id))) throw new Error(message);
}

function revalidateAdminCauses() {
  revalidatePath("/dashboard/admin/causes");
  revalidateTag(DISCOVER_CACHE_TAG);
}

/** Approve or reject a cause (admin function). */
export async function updateCauseStatus(
  causeId: string,
  status: "approved" | "rejected",
  rejectionReason?: string,
): Promise<Cause> {
  await requireAdminOrManager();

  if (status !== "approved" && status !== "rejected") {
    throw new Error(`Invalid status value: ${status}`);
  }
  const updated =
    status === "approved"
      ? await approveCause(causeId)
      : await rejectCause(causeId, rejectionReason);
  revalidateAdminCauses();
  return updated as unknown as Cause;
}

/**
 * Locks a cause's detail page (still shown in listings): used for causes
 * missing real content instead of hiding them outright. Cleared
 * automatically when a submitted edit for the cause is approved, or
 * manually via unpauseCause.
 */
export async function pauseCause(causeId: string): Promise<void> {
  await requireAdminOrManager();
  await prisma.cause.update({
    where: { id: causeId },
    data: { paused: true, paused_at: new Date() },
  });
  revalidateAdminCauses();
  revalidatePath("/causes");
}

export async function unpauseCause(causeId: string): Promise<void> {
  await requireAdminOrManager();
  await prisma.cause.update({
    where: { id: causeId },
    data: { paused: false, paused_at: null },
  });
  revalidateAdminCauses();
  revalidatePath("/causes");
}

/** Get all pending cause edits for admin review. */
export async function getCauseEdits(): Promise<CauseEditWithProfile[]> {
  try {
    await requireAdminOrManager(
      "Unauthorized: Admin or manager access required",
    );

    const data = await prisma.cause_edits.findMany({
      where: { status: "pending" },
      include: {
        user: { select: { fullName: true, email: true, profilePhoto: true } },
        sections: { select: { id: true, heading: true, description: true } },
      },
      orderBy: { created_at: "desc" },
    });

    return data.map((d) => ({
      ...d,
      profiles: d.user
        ? {
            full_name: d.user.fullName,
            email: d.user.email,
            profile_photo: d.user.profilePhoto,
          }
        : undefined,
      cause_edit_sections: d.sections,
    }));
  } catch (error) {
    console.error("Error fetching cause edits:", error);
    throw error;
  }
}

export async function deleteCause(causeId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user?.id) throw new Error("Not authenticated");

  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { userId: true, deleted_at: true },
  });
  if (!cause) throw new Error("Cause not found");
  if (cause.deleted_at) throw new Error("Campaign already removed");
  const isOwner = cause.userId === user.id;
  const isAdmin = !isOwner && (await isAdminOrManager(user.id));
  if (!isOwner && !isAdmin) {
    throw new Error("You can only delete your own campaigns");
  }

  try {
    await removeCause(causeId, {
      deletedBy: isOwner ? "owner" : "admin",
      deletedReason: isOwner ? "owner deleted campaign" : "admin removal",
    });
  } catch (error) {
    if (error instanceof CauseDeleteBlockedError) throw error;
    console.error("Error deleting cause:", error);
    throw new Error("Could not delete this campaign. Please try again.");
  }
  revalidatePath("/dashboard/causes");
}

export async function updateCauseTrustMetrics(
  causeId: string,
  metrics: CauseTrustMetricsInput,
): Promise<void> {
  const user = await getCurrentUser();
  const isAdmin = user?.id ? await isAdminOrManager(user.id) : false;
  if (!isAdmin) {
    throw new Error("Unauthorized: Only admins can update trust metrics");
  }

  try {
    await prisma.cause.update({
      where: { id: causeId },
      data: {
        trust_score: metrics.trust_score || undefined,
        verified_status: metrics.verified_status,
        updatedAt: new Date(),
      },
    });

    revalidateAdminCauses();
    revalidatePath(`/campaigns/${causeId}`);
  } catch (error) {
    console.error("Error updating trust metrics:", error);
    throw error;
  }
}
