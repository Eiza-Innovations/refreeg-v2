import { z } from "zod";
import { emailAudienceValues } from "@/lib/options/email-audience.options";
import { emailMergeTagValues } from "@/lib/options/email-merge-tag.options";

export const TITLE_MAX = 120;
export const HEADING_MAX = 150;
export const PARAGRAPH_MAX = 2000;
export const BUTTON_LABEL_MAX = 40;
export const ALT_MAX = 150;
export const URL_MAX = 2048;
export const BLOCKS_MAX = 30;
const EMAIL_IMAGE_PREFIX = "uploads/emails/";

/** `{first_name}` style tokens; the name is what goes between the braces. */
export const MERGE_TAG_PATTERN = /\{([a-z_]+)\}/g;

const unknownTag = (text: string) =>
  [...text.matchAll(MERGE_TAG_PATTERN)]
    .map((match) => match[1])
    .find((tag) => !emailMergeTagValues.includes(tag));

/** Plain text that may hold merge tags; unknown tags are typos, so refuse them. */
const taggedText = (max: number, empty: string) =>
  z
    .string()
    .trim()
    .min(1, empty)
    .max(max, `Keep this under ${max} characters`)
    .superRefine((text, ctx) => {
      const tag = unknownTag(text);
      if (tag) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Unknown tag {${tag}}`,
        });
      }
    });

/** A full https:// link or a path on RefreeG such as /causes. */
const isEmailLink = (value: string) => {
  if (value.startsWith("/")) return !value.startsWith("//");
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

const link = z
  .string()
  .trim()
  .max(URL_MAX, "This link is too long")
  .refine(isEmailLink, "Use a link starting with https:// or /");

const blockId = z.string().min(1);

export const emailBlockSchema = z.discriminatedUnion("type", [
  z.object({
    id: blockId,
    type: z.literal("heading"),
    text: taggedText(HEADING_MAX, "Write a heading"),
  }),
  z.object({
    id: blockId,
    type: z.literal("paragraph"),
    text: taggedText(PARAGRAPH_MAX, "Write some text"),
  }),
  z.object({
    id: blockId,
    type: z.literal("image"),
    key: z
      .string()
      .refine(
        (key) => key.startsWith(EMAIL_IMAGE_PREFIX) && !key.includes(".."),
        "Upload an image",
      ),
    alt: z
      .string()
      .trim()
      .min(1, "Describe the image for people who cannot see it")
      .max(ALT_MAX, `Keep this under ${ALT_MAX} characters`),
    href: z.union([z.literal(""), link]),
  }),
  z.object({
    id: blockId,
    type: z.literal("button"),
    label: z
      .string()
      .trim()
      .min(1, "Add button text")
      .max(BUTTON_LABEL_MAX, `Keep this under ${BUTTON_LABEL_MAX} characters`),
    url: link,
  }),
]);

/**
 * Empty `sendAt` means send now. `sendLater` is the form's "Schedule" choice:
 * it makes `sendAt` required, and a given `sendAt` must always be in the future.
 */
export const announcementSchema = z
  .object({
    audience: z.enum(emailAudienceValues, {
      errorMap: () => ({ message: "Choose who gets this" }),
    }),
    title: taggedText(TITLE_MAX, "Add a subject"),
    blocks: z
      .array(emailBlockSchema)
      .max(BLOCKS_MAX, `Use at most ${BLOCKS_MAX} blocks`)
      .refine(
        (blocks) =>
          blocks.some((b) => b.type === "heading" || b.type === "paragraph"),
        "Add some text",
      ),
    sendAt: z.string(),
    sendLater: z.boolean().default(false),
  })
  .superRefine(({ sendAt, sendLater }, ctx) => {
    if (!sendAt) {
      if (sendLater) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sendAt"],
          message: "Pick a time to send",
        });
      }
      return;
    }
    const time = new Date(sendAt).getTime();
    if (Number.isNaN(time) || time <= Date.now()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sendAt"],
        message: "Pick a time in the future",
      });
    }
  });

export type AnnouncementInput = z.input<typeof announcementSchema>;

/**
 * Keys block errors by their full path (`blocks.2.url`) so each one shows
 * under its own field; other fields keep their plain name.
 */
export function announcementErrors(
  issues: z.ZodIssue[],
  only?: readonly string[],
) {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.join(".");
    if (!key || errors[key]) continue;
    if (only && !only.includes(String(issue.path[0]))) continue;
    errors[key] = issue.message;
  }
  return errors;
}
