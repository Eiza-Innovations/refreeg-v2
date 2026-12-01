"use server";

import { prisma } from "@/lib/prisma";
import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { actionErrorMessage } from "@/lib/api/action-error";
import { countAudience, unmatchedAddresses } from "@/lib/email/audience";
import { UNKNOWN_ANNOUNCEMENT } from "@/lib/email/announcement-errors";
import {
  announcementAudience,
  announcementBlocks,
  maxRecipients,
} from "@/lib/email/announcement-rows";
import { audienceSpecSchema } from "@/lib/schemas/email-audience.schema";
import { isUuid } from "@/lib/uuid";
import type {
  AnnouncementDetail,
  AnnouncementItem,
  AnnouncementStatus,
  AudienceReach,
} from "@/types/email-types";
import type { AudienceSpec } from "@/types/email-audience-types";

const HISTORY_LIMIT = 50;

export async function getAudienceReach(
  input: AudienceSpec,
): Promise<
  { success: true; data: AudienceReach } | { success: false; error: string }
> {
  try {
    await requireAdminOrManager();
    const parsed = audienceSpecSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message };
    }
    const [count, unmatched] = await Promise.all([
      countAudience(parsed.data),
      unmatchedAddresses(parsed.data),
    ]);
    return {
      success: true,
      data: { count, max: maxRecipients(), unmatched },
    };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function getAnnouncement(
  id: string,
): Promise<
  | { success: true; data: AnnouncementDetail }
  | { success: false; error: string }
> {
  try {
    await requireAdminOrManager();
    if (!isUuid(id)) return UNKNOWN_ANNOUNCEMENT;
    const row = await prisma.emailAnnouncement.findUnique({
      where: { id },
      select: {
        id: true,
        audience: true,
        audience_spec: true,
        title: true,
        message: true,
        link_path: true,
        blocks: true,
        status: true,
        scheduled_at: true,
      },
    });
    if (!row) return { success: false, error: "Announcement not found" };
    return {
      success: true,
      data: {
        id: row.id,
        audience: announcementAudience(row),
        title: row.title,
        blocks: announcementBlocks(row),
        status: row.status as AnnouncementStatus,
        scheduledAt: row.scheduled_at.toISOString(),
      },
    };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function getAnnouncements(): Promise<
  | { success: true; data: AnnouncementItem[] }
  | { success: false; error: string }
> {
  try {
    await requireAdminOrManager();
    const rows = await prisma.emailAnnouncement.findMany({
      orderBy: { created_at: "desc" },
      take: HISTORY_LIMIT,
      select: {
        id: true,
        title: true,
        audience: true,
        audience_spec: true,
        status: true,
        scheduled_at: true,
        completed_at: true,
        recipient_count: true,
        sent_count: true,
        failed_count: true,
        failure_reason: true,
      },
    });
    return {
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        title: row.title,
        audience: row.audience,
        audienceSpec: announcementAudience(row),
        status: row.status as AnnouncementStatus,
        scheduledAt: row.scheduled_at.toISOString(),
        completedAt: row.completed_at?.toISOString() ?? null,
        recipientCount: row.recipient_count,
        sentCount: row.sent_count,
        failedCount: row.failed_count,
        failureReason: row.failure_reason,
      })),
    };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}
