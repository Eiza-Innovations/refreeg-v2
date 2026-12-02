"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin-auth";
import { actionErrorMessage } from "@/lib/api/action-error";
import { countAudience } from "@/lib/email/audience";
import { EMAIL_ADMIN_PATH } from "@/lib/email/admin-path";
import { toPlainText } from "@/lib/email/announcement-content";
import { maxRecipients, overCapMessage } from "@/lib/email/announcement-rows";
import { processDueAnnouncements } from "@/lib/email/announcement-sender";
import {
  announcementSchema,
  type AnnouncementInput,
} from "@/lib/schemas/email-announcement.schema";
import { UNKNOWN_ANNOUNCEMENT } from "@/lib/email/announcement-errors";
import { isUuid } from "@/lib/uuid";

/** Validates the form and checks the audience fits the per-send limit. */
async function parseAnnouncement(input: AnnouncementInput) {
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message } as const;
  }
  const recipientCount = await countAudience(parsed.data.audience);
  if (recipientCount > maxRecipients()) {
    return { error: overCapMessage(recipientCount) } as const;
  }
  const { audience, title, blocks, sendAt } = parsed.data;
  return {
    sendNow: !sendAt,
    data: {
      title,
      audience: audience.base,
      audience_spec: audience,
      blocks,
      message: toPlainText(blocks, {}),
      scheduled_at: sendAt ? new Date(sendAt) : new Date(),
      recipient_count: recipientCount,
    },
  } as const;
}

export async function createAnnouncement(input: AnnouncementInput) {
  try {
    const admin = await requireAdmin();
    const parsed = await parseAnnouncement(input);
    if ("error" in parsed) return { success: false, error: parsed.error };

    const announcement = await prisma.emailAnnouncement.create({
      data: { ...parsed.data, created_by: admin.id },
      select: { id: true },
    });
    await prisma.logs.create({
      data: {
        action: `email-announcement:${announcement.id}`,
        admin_id: admin.id,
      },
    });

    // Scheduled ones are picked up by the poller; "now" starts right away.
    if (parsed.sendNow) after(() => processDueAnnouncements());
    revalidatePath(EMAIL_ADMIN_PATH);
    return { success: true, data: { id: announcement.id } };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

const NOT_EDITABLE =
  "This announcement has already started sending or was cancelled";

/** Edits only while still scheduled; the conditional update loses safely to the poller. */
export async function updateAnnouncement(id: string, input: AnnouncementInput) {
  try {
    const admin = await requireAdmin();
    if (!isUuid(id)) return UNKNOWN_ANNOUNCEMENT;
    const parsed = await parseAnnouncement(input);
    if ("error" in parsed) return { success: false, error: parsed.error };

    const result = await prisma.emailAnnouncement.updateMany({
      where: { id, status: "scheduled" },
      data: parsed.data,
    });
    if (result.count !== 1) return { success: false, error: NOT_EDITABLE };
    await prisma.logs.create({
      data: { action: `email-announcement-edit:${id}`, admin_id: admin.id },
    });

    if (parsed.sendNow) after(() => processDueAnnouncements());
    revalidatePath(EMAIL_ADMIN_PATH);
    return { success: true, data: { id } };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function cancelAnnouncement(id: string) {
  try {
    const admin = await requireAdmin();
    if (!isUuid(id)) return UNKNOWN_ANNOUNCEMENT;
    const result = await prisma.emailAnnouncement.updateMany({
      where: { id, status: "scheduled" },
      data: { status: "cancelled", completed_at: new Date() },
    });
    if (result.count !== 1) return { success: false, error: NOT_EDITABLE };
    await prisma.logs.create({
      data: { action: `email-announcement-cancel:${id}`, admin_id: admin.id },
    });
    revalidatePath(EMAIL_ADMIN_PATH);
    return { success: true };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}
