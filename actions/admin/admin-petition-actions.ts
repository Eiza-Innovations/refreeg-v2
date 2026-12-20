"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { DISCOVER_CACHE_TAG } from "@/lib/causes/discover-constants";
import { logAdminActivity } from "@/lib/admin/activity-log";
import { recordReviewDecision } from "@/lib/admin/review-decisions";
import { prisma } from "@/lib/prisma";
import { petitionDecisionSchema } from "@/lib/schemas/petition-decision.schema";
import {
  sendPetitionApprovedEmailForUser,
  sendPetitionRejectedEmailForUser,
} from "@/services/mail";
import type { PetitionStatus } from "@/types/common-types";
import type {
  AdminPetitionEdit,
  AdminPetitionRow,
  PetitionDecisionResult,
} from "@/types/petition-types";

const ownerSelect = {
  fullName: true,
  email: true,
  profilePhoto: true,
} as const;

const toProfiles = (owner: {
  fullName: string | null;
  email: string | null;
  profilePhoto: string | null;
}) => ({
  full_name: owner.fullName,
  email: owner.email,
  profile_photo: owner.profilePhoto,
});

export async function listAdminPetitions(
  status?: PetitionStatus,
): Promise<AdminPetitionRow[]> {
  await requireAdminOrManager();

  const petitions = await prisma.petitions.findMany({
    where: status ? { status } : undefined,
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      title: true,
      category: true,
      goal: true,
      raised: true,
      status: true,
      rejection_reason: true,
      image: true,
      created_at: true,
      updated_at: true,
      user_id: true,
      user: { select: ownerSelect },
    },
  });

  return petitions.map(({ user, ...petition }) => ({
    ...petition,
    profiles: toProfiles(user),
  }));
}

export async function getPetitionEdits(): Promise<AdminPetitionEdit[]> {
  await requireAdminOrManager();

  const edits = await prisma.petition_edits.findMany({
    where: { status: "pending" },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      original_petition_id: true,
      title: true,
      description: true,
      category: true,
      goal: true,
      image: true,
      multimedia: true,
      video_links: true,
      days_active: true,
      status: true,
      rejection_reason: true,
      created_at: true,
      updated_at: true,
      user_id: true,
      user: { select: ownerSelect },
      petition_edit_sections: {
        select: { id: true, heading: true, description: true },
      },
    },
  });

  return edits.map((edit) => ({ ...edit, profiles: toProfiles(edit.user) }));
}

/** Applies the owner's pending edit, or just flips the status when there is none. */
async function approvePetition(petitionId: string) {
  return prisma.$transaction(async (tx) => {
    const edit = await tx.petition_edits.findFirst({
      where: { original_petition_id: petitionId, status: "pending" },
      orderBy: { created_at: "desc" },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        goal: true,
        image: true,
        days_active: true,
        multimedia: true,
        video_links: true,
        petition_edit_sections: {
          select: { heading: true, description: true },
        },
      },
    });

    if (!edit) {
      const petition = await tx.petitions.update({
        where: { id: petitionId },
        data: { status: "approved", updated_at: new Date() },
        select: { user_id: true, title: true },
      });
      return { petition, editReview: false };
    }

    const { id: editId, petition_edit_sections: sections, ...fields } = edit;
    await tx.petition_edit_sections.deleteMany({
      where: { petition_edit_id: editId },
    });
    // Filtering on status makes a second reviewer fail with P2025.
    await tx.petition_edits.delete({
      where: { id: editId, status: "pending" },
    });
    await tx.petition_sections.deleteMany({
      where: { petition_id: petitionId },
    });
    await tx.petition_sections.createMany({
      data: sections.map((section) => ({
        ...section,
        petition_id: petitionId,
      })),
    });
    const petition = await tx.petitions.update({
      where: { id: petitionId },
      data: { ...fields, status: "approved", updated_at: new Date() },
      select: { user_id: true, title: true },
    });
    return { petition, editReview: true };
  });
}

async function rejectPetition(petitionId: string, reason: string | null) {
  return prisma.$transaction(async (tx) => {
    const edit = await tx.petition_edits.findFirst({
      where: { original_petition_id: petitionId, status: "pending" },
      orderBy: { created_at: "desc" },
      select: { id: true },
    });
    if (edit) {
      await tx.petition_edits.update({
        where: { id: edit.id, status: "pending" },
        data: {
          status: "rejected",
          rejection_reason: reason,
          updated_at: new Date(),
        },
      });
    }

    const petition = await tx.petitions.update({
      where: { id: petitionId },
      data: {
        status: "rejected",
        rejection_reason: reason,
        updated_at: new Date(),
      },
      select: { user_id: true, title: true },
    });
    return { petition, editReview: Boolean(edit) };
  });
}

export async function updatePetitionStatus(
  petitionId: string,
  status: "approved" | "rejected",
  rejectionReason?: string,
): Promise<PetitionDecisionResult> {
  const admin = await requireAdminOrManager();

  const parsed = petitionDecisionSchema.safeParse({
    petitionId,
    status,
    rejectionReason,
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }
  const reason = parsed.data.rejectionReason || null;

  let decision;
  try {
    decision =
      status === "approved"
        ? await approvePetition(petitionId)
        : await rejectPetition(petitionId, reason);
  } catch (error) {
    console.error("[AdminPetitions] Failed to update status:", error);
    const gone =
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025";
    return {
      success: false,
      error: gone
        ? "This petition was already reviewed or no longer exists"
        : "Couldn't update the petition. Try again.",
    };
  }

  const { petition, editReview } = decision;
  try {
    await (status === "approved"
      ? sendPetitionApprovedEmailForUser(petition.user_id, {
          petitionName: petition.title,
        })
      : sendPetitionRejectedEmailForUser(petition.user_id, {
          petitionName: petition.title,
          rejectionReason: reason ?? "No reason provided",
        }));
  } catch (error) {
    console.error("[AdminPetitions] Failed to send decision email:", error);
  }

  await recordReviewDecision({
    actorId: admin.id,
    kind: "petition",
    targetId: petitionId,
    decision: status,
    editReview,
  });
  await logAdminActivity(
    status === "approved" ? "approve-petition" : "reject-petition",
    admin.id,
  );

  revalidatePath("/dashboard/admin/petitions");
  revalidateTag(DISCOVER_CACHE_TAG);
  return { success: true };
}
