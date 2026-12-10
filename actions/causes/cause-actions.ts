"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { getCreationBlock } from "@/lib/auth/require-kyc";
import { warmCauseImage } from "@/lib/media/cause-image-render";
import { resolveCampaignLocation } from "@/lib/locations/campaign-location";
import { notifyManagersOfCreation } from "@/lib/organizations/organization-mail";
import { isCauseSlugTaken } from "@/lib/causes/cause-slug-taken";
import {
  ownedMediaKeys,
  resolveCauseGallery,
  resolveCauseMedia,
  resolveEditCover,
} from "@/lib/causes/cause-upload";
import { requireCampaignLocation } from "@/lib/causes/require-campaign-location";
import { daysBetween } from "@/lib/causes/days-active";
import { notifyAdminsOfCauseSubmission } from "@/lib/causes/notify-cause-submission";
import {
  createIfNoPendingEdit,
  hasPendingCauseEdit,
} from "@/lib/causes/pending-cause-edit";
import { mapPrismaToCause } from "@/lib/causes/map-cause";
import { allocateUniqueCauseSlug } from "@/lib/causes/slug";
import type { Cause, CauseFormData } from "@/types";

const PENDING_EDIT_MESSAGE =
  "You already have a pending edit for this cause. Please wait for it to be reviewed before making another change.";

const parseGoal = (goal: string | number) =>
  typeof goal === "string" ? Number.parseFloat(goal) : goal;

function warmCover(coverImageUrl: string | null) {
  after(() =>
    warmCauseImage(coverImageUrl).catch((err) =>
      console.error("Cause cover warm failed:", err),
    ),
  );
}

/**
 * Create a new cause
 */
export async function createCause(
  userId: string,
  causeData: CauseFormData,
): Promise<Cause> {
  const session = await auth();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId || sessionUserId !== userId) {
    throw new Error("You need to be signed in to create a campaign.");
  }
  const block = await getCreationBlock(sessionUserId);
  if (block) throw new Error(block.message);

  const location = requireCampaignLocation(causeData.location);
  const causeId = crypto.randomUUID();
  const coverImageUrl = causeData.coverImage
    ? await resolveCauseMedia(
        causeData.coverImage,
        sessionUserId,
        causeId,
        "cover",
      )
    : null;
  const daysActive = daysBetween(causeData.startDate, causeData.endDate);
  const multimediaUrls = await resolveCauseGallery(
    causeData.multimedia,
    sessionUserId,
    causeId,
  );

  try {
    const slug = await allocateUniqueCauseSlug(causeData.title, {
      shortId: causeId,
      isTaken: (candidate) => isCauseSlugTaken(candidate),
    });

    const cause = await prisma.$transaction(async (tx) => {
      const newCause = await tx.cause.create({
        data: {
          id: causeId,
          userId,
          title: causeData.title,
          slug,
          category: causeData.category,
          goal: parseGoal(causeData.goal),
          status: "pending",
          image: coverImageUrl,
          daysActive,
          start_date: causeData.startDate
            ? new Date(causeData.startDate)
            : null,
          end_date: causeData.endDate ? new Date(causeData.endDate) : null,
          multimedia: multimediaUrls,
          videoLinks: causeData.video_links || [],
          summary: causeData.summary || null,
          location,
        },
      });

      if (causeData.sections && causeData.sections.length > 0) {
        await tx.cause_sections.createMany({
          data: causeData.sections.map((section) => ({
            cause_id: newCause.id,
            heading: section.heading,
            description: section.description,
          })),
        });
      }

      return newCause;
    });

    await notifyAdminsOfCauseSubmission(
      userId,
      causeData.title,
      "/dashboard/admin/causes?tab=pending",
    );
    warmCover(coverImageUrl);
    after(() =>
      notifyManagersOfCreation(sessionUserId, "campaign", causeData.title),
    );

    revalidatePath("/dashboard/causes");
    return mapPrismaToCause(cause);
  } catch (causeError) {
    console.error("Error creating cause:", causeError);
    throw causeError;
  }
}

/**
 * Submit a cause edit request (goes into cause_edits table)
 */
export async function updateCause(
  causeId: string,
  userId: string,
  causeData: Partial<CauseFormData>,
) {
  const session = await auth();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId || sessionUserId !== userId) {
    throw new Error("You need to be signed in to edit your own campaign.");
  }
  const causeOwnership = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { userId: true, image: true, multimedia: true },
  });
  if (!causeOwnership) throw new Error("Campaign not found.");
  if (causeOwnership.userId !== sessionUserId) {
    throw new Error("You can only request edits for campaigns you own.");
  }

  const existingMediaKeys = ownedMediaKeys(causeOwnership);

  const location = await resolveCampaignLocation(causeData.location);

  if (await hasPendingCauseEdit(causeId)) throw new Error(PENDING_EDIT_MESSAGE);

  const coverImageUrl = await resolveEditCover(
    causeData,
    sessionUserId,
    causeId,
    existingMediaKeys,
  );

  const daysActive = daysBetween(causeData.startDate, causeData.endDate);
  const multimediaUrls = await resolveCauseGallery(
    causeData.multimedia,
    sessionUserId,
    causeId,
    existingMediaKeys,
  );

  try {
    const editData = await createIfNoPendingEdit(causeId, async (tx) => {
      const edit = await tx.cause_edits.create({
        data: {
          original_cause_id: causeId,
          user_id: userId,
          title: causeData.title || "",
          category: causeData.category || "",
          goal:
            typeof causeData.goal === "string"
              ? Number.parseFloat(causeData.goal)
              : causeData.goal || 0,
          image: coverImageUrl,
          days_active: daysActive,
          start_date: causeData.startDate
            ? new Date(causeData.startDate)
            : null,
          end_date: causeData.endDate ? new Date(causeData.endDate) : null,
          multimedia: multimediaUrls,
          video_links: causeData.video_links || [],
          summary: causeData.summary || null,
          location,
          status: "pending",
        },
      });

      if (causeData.sections && causeData.sections.length > 0) {
        await tx.cause_edit_sections.createMany({
          data: causeData.sections.map((section) => ({
            cause_edit_id: edit.id,
            heading: section.heading,
            description: section.description,
          })),
        });
      }

      return edit;
    });
    if (!editData) throw new Error(PENDING_EDIT_MESSAGE);

    await notifyAdminsOfCauseSubmission(
      userId,
      causeData.title || "Cause Edit",
      "/dashboard/admin/causes",
    );
    warmCover(coverImageUrl);

    revalidatePath("/dashboard/causes");
    return editData;
  } catch (error) {
    console.error("Error saving cause edit:", error);
    throw error;
  }
}
