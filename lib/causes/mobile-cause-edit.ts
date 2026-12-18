import type { Prisma } from "@prisma/client";
import { createIfNoPendingEdit } from "@/lib/causes/pending-cause-edit";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import type {
  MobileCauseEditBody,
  MobileCauseRecord,
  MobileCauseSchedule,
} from "@/types/mobile-cause-types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Why an edit body can't be accepted, or null when it can. */
export function mobileCauseUploadError(
  body: MobileCauseEditBody,
  userId: string,
) {
  const isOwnKey = (key: unknown) => isOwnUploadKey(key, "causes", userId);

  if (body.coverImageS3Key && !isOwnKey(body.coverImageS3Key)) {
    return "Invalid cover image upload key";
  }
  const keys: unknown = body.multimediaS3Keys;
  if (keys !== undefined && !(Array.isArray(keys) && keys.every(isOwnKey))) {
    return "Invalid multimedia upload key";
  }
  return null;
}

/** Parses the optional start and end dates, or explains what is wrong. */
export function parseMobileCauseSchedule(
  body: MobileCauseEditBody,
): { error: string } | MobileCauseSchedule {
  const startDate = body.startDate == null ? null : new Date(body.startDate);
  const endDate = body.endDate == null ? null : new Date(body.endDate);

  if (startDate && Number.isNaN(startDate.getTime())) {
    return { error: "Invalid startDate" };
  }
  if (endDate && Number.isNaN(endDate.getTime())) {
    return { error: "Invalid endDate" };
  }
  if (!startDate || !endDate) {
    return { startDate, endDate, daysActive: null };
  }
  if (endDate < startDate) return { error: "endDate must be after startDate" };

  const daysActive = Math.ceil(
    (endDate.getTime() - startDate.getTime()) / DAY_MS,
  );
  return { startDate, endDate, daysActive };
}

/**
 * Queues an edit for admin review; blank fields keep the live values.
 * Returns null when another edit is already waiting.
 */
export function createMobileCauseEdit(
  cause: MobileCauseRecord,
  body: MobileCauseEditBody,
  schedule: MobileCauseSchedule,
  goal: number,
) {
  return createIfNoPendingEdit(cause.id, async (tx) => {
    const edit = await tx.cause_edits.create({
      data: {
        original_cause_id: cause.id,
        user_id: cause.userId,
        title: body.title || cause.title,
        category: body.category || cause.category,
        description:
          body.description || body.summary || cause.description || "",
        goal,
        image: body.coverImageS3Key || cause.image,
        days_active: schedule.daysActive || cause.daysActive,
        start_date: schedule.startDate ?? cause.start_date,
        end_date: schedule.endDate ?? cause.end_date,
        multimedia:
          body.multimediaS3Keys ||
          (cause.multimedia as Prisma.cause_editsCreateInput["multimedia"]),
        video_links: body.video_links || cause.videoLinks,
        summary: body.summary || cause.summary,
        location: body.location || cause.location,
        status: "pending",
      },
    });

    if (body.sections?.length) {
      await tx.cause_edit_sections.createMany({
        data: body.sections.map((section) => ({
          cause_edit_id: edit.id,
          heading: String(section?.heading ?? ""),
          description: String(section?.description ?? ""),
        })),
      });
    }

    return edit;
  });
}
