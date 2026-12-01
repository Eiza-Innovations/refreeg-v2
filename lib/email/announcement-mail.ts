import { sendMail } from "@/services/mail";
import {
  personalize,
  toPlainText,
  toTemplateBlocks,
} from "@/lib/email/announcement-content";
import { unsubscribeUrl } from "@/lib/email/unsubscribe-token";
import type { AnnouncementContent, MergeTagValues } from "@/types/email-types";

/**
 * Template context for one recipient, shared by real sends, the admin's test
 * send and the preview so all three render the same email.
 */
export function announcementContext(
  content: AnnouncementContent,
  values: MergeTagValues,
  userId: string,
) {
  return {
    title: personalize(content.title, values),
    blocks: toTemplateBlocks(content.blocks, values),
    unsubscribeUrl: unsubscribeUrl(userId),
    currentYear: new Date().getFullYear(),
  };
}

/** Builds and sends one recipient's personalised announcement. */
export function sendAnnouncementMail(
  to: string,
  userId: string,
  content: AnnouncementContent,
  values: MergeTagValues,
  subjectPrefix = "",
) {
  const context = announcementContext(content, values, userId);
  return sendMail({
    to,
    subject: `${subjectPrefix}${context.title}`,
    templateName: "announcement",
    context,
    text: toPlainText(content.blocks, values),
    mailHeaders: {
      "List-Unsubscribe": `<${context.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
}
