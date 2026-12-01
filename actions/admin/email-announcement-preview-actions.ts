"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { actionErrorMessage } from "@/lib/api/action-error";
import { renderTemplate } from "@/lib/email/render-template";
import { usedMergeTags } from "@/lib/email/announcement-content";
import { loadMergeTagValues } from "@/lib/email/merge-tag-data";
import {
  announcementContext,
  sendAnnouncementMail,
} from "@/lib/email/announcement-mail";
import {
  announcementSchema,
  emailBlockSchema,
  TITLE_MAX,
  type AnnouncementInput,
} from "@/lib/schemas/email-announcement.schema";
import type { AnnouncementPreviewInput, EmailBlock } from "@/types/email-types";

/** The signed-in admin's own merge-tag values, for previews and test sends. */
async function ownMergeValues(
  userId: string,
  title: string,
  blocks: EmailBlock[],
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      displayName: true,
      fullName: true,
    },
  });
  if (!user) throw new Error("Your account could not be found");
  const values = await loadMergeTagValues([user], usedMergeTags(title, blocks));
  return { user, values: values.get(user.id) ?? {} };
}

const previewSchema = z.object({
  title: z.string().max(TITLE_MAX),
  blocks: z.array(emailBlockSchema),
});

/** Renders the real email, with the signed-in admin's own details filled in. */
export async function previewAnnouncement(input: AnnouncementPreviewInput) {
  try {
    const admin = await requireAdminOrManager();
    const parsed = previewSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0].message };
    }
    const { title, blocks } = parsed.data;
    const { user, values } = await ownMergeValues(admin.id, title, blocks);
    const html = renderTemplate(
      "announcement",
      announcementContext({ title, blocks }, values, user.id),
    );
    return { success: true as const, data: { html } };
  } catch (error) {
    return { success: false as const, error: actionErrorMessage(error) };
  }
}

export async function sendTestAnnouncement(input: AnnouncementInput) {
  try {
    const admin = await requireAdminOrManager();
    const parsed = announcementSchema.safeParse({
      ...input,
      sendAt: "",
      sendLater: false,
    });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message };
    }
    const { title, blocks } = parsed.data;
    const { user, values } = await ownMergeValues(admin.id, title, blocks);
    if (!user.email) {
      return { success: false, error: "Your account has no email address" };
    }
    const result = await sendAnnouncementMail(
      user.email,
      user.id,
      { title, blocks },
      values,
      "[Test] ",
    );
    if (!result.success) {
      return { success: false, error: "The test email could not be sent" };
    }
    return { success: true, data: { email: user.email } };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}
