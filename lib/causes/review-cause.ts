import { appUrl } from "@/lib/app-url";
import type { cause_edits } from "@prisma/client";
import { recordWebEvent } from "@/lib/notifications/web-push-events";
import { prisma } from "@/lib/prisma";
import { resolveCampaignLocation } from "@/lib/locations/campaign-location";
import { sendCauseRejectedEmailForUser } from "@/services/mail";

function findPendingEdit(causeId: string) {
  return prisma.cause_edits.findFirst({
    where: { original_cause_id: causeId, status: "pending" },
    orderBy: { created_at: "desc" },
  });
}

/** Copies an owner's pending edit onto the cause, approves it and drops the edit. */
async function applyPendingEdit(causeId: string, edit: cause_edits) {
  const location = await resolveCampaignLocation(edit.location);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cause.update({
      where: { id: causeId },
      data: {
        title: edit.title,
        category: edit.category,
        goal: edit.goal,
        image: edit.image,
        daysActive: edit.days_active,
        start_date: edit.start_date || new Date(),
        end_date: edit.end_date,
        multimedia: edit.multimedia,
        videoLinks: edit.video_links,
        summary: edit.summary,
        location,
        status: "approved",
        paused: false,
        paused_at: null,
        updatedAt: new Date(),
      },
    });

    const editSections = await tx.cause_edit_sections.findMany({
      where: { cause_edit_id: edit.id },
    });
    if (editSections.length > 0) {
      await tx.cause_sections.deleteMany({ where: { cause_id: causeId } });
      await tx.cause_sections.createMany({
        data: editSections.map((s) => ({
          cause_id: causeId,
          heading: s.heading,
          description: s.description,
        })),
      });
    }

    await tx.cause_edits.delete({ where: { id: edit.id } });
    await recordWebEvent(
      tx,
      `campaign:published:${causeId}`,
      "publication",
      causeId,
    );
    return updated;
  });
}

/** Approves a cause that has no pending edit, once its location resolves. */
async function approveCauseAsIs(causeId: string) {
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { location: true },
  });
  await resolveCampaignLocation(cause?.location);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cause.update({
      where: { id: causeId },
      data: { status: "approved", updatedAt: new Date() },
    });
    await recordWebEvent(
      tx,
      `campaign:published:${causeId}`,
      "publication",
      causeId,
    );
    return updated;
  });
}

export async function approveCause(causeId: string) {
  const edit = await findPendingEdit(causeId);
  try {
    return edit
      ? await applyPendingEdit(causeId, edit)
      : await approveCauseAsIs(causeId);
  } catch (error) {
    console.error(
      edit
        ? "Error updating cause with approved edit:"
        : "Error approving cause:",
      error,
    );
    throw error;
  }
}

export async function rejectCause(causeId: string, rejectionReason?: string) {
  try {
    const edit = await findPendingEdit(causeId);
    if (edit) {
      await prisma.cause_edits.update({
        where: { id: edit.id },
        data: { status: "rejected", rejection_reason: rejectionReason },
      });
    }

    const data = await prisma.cause.update({
      where: { id: causeId },
      data: {
        status: "rejected",
        rejectionReason,
        updatedAt: new Date(),
      },
    });

    try {
      await sendCauseRejectedEmailForUser(data.userId, {
        causeName: data.title,
        rejectionReason,
        dashboardUrl: `${appUrl()}/dashboard/causes?status=rejected`,
      });
    } catch (emailError) {
      console.error("Error sending cause rejection email:", emailError);
    }
    return data;
  } catch (error) {
    console.error("Error updating cause status:", error);
    throw error;
  }
}
