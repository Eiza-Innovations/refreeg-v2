import { sendMail } from "@/services/mail";
import {
  legacyBlocks,
  personalize,
  toPlainText,
  toTemplateBlocks,
} from "@/lib/email/announcement-content";
import { unsubscribeUrl } from "@/lib/email/unsubscribe-token";
import type {
  AnnouncementContent,
  EmailBlock,
  MergeTagValues,
} from "@/types/email-types";

/** Upper bound on one announcement's audience, to stay inside the mail plan. */
export const maxRecipients = () =>
  Number(process.env.ANNOUNCEMENT_MAX_RECIPIENTS) || 10_000;

export const overCapMessage = (count: number) =>
  `This audience has ${count.toLocaleString()} people, over the limit of ${maxRecipients().toLocaleString()} per announcement`;

/** Blocks for a stored row; rows saved before blocks render from their old fields. */
export const announcementBlocks = (row: {
  title: string;
  message: string;
  link_path: string | null;
  blocks: unknown;
}) => (row.blocks as EmailBlock[] | null) ?? legacyBlocks(row);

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
