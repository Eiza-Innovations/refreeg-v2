import { MERGE_TAG_PATTERN } from "@/lib/schemas/email-announcement.schema";
import type {
  EmailBlock,
  MergeTagValues,
  TemplateBlock,
} from "@/types/email-types";

export const appUrl = () =>
  process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com";

/**
 * Fills `{tag}` tokens from the recipient's values. Plain string replacement on
 * purpose: admin text is never compiled as a template, and Handlebars escapes
 * the result when it renders.
 */
export const personalize = (text: string, values: MergeTagValues) =>
  text.replace(MERGE_TAG_PATTERN, (token, tag: string) =>
    // Own keys only: `{constructor}` must not reach Object.prototype.
    Object.hasOwn(values, tag) ? values[tag] : token,
  );

/** Every merge tag the subject and blocks use, so unused stats are never queried. */
export function usedMergeTags(title: string, blocks: EmailBlock[]) {
  const texts = [title];
  for (const block of blocks) {
    if (block.type === "heading" || block.type === "paragraph") {
      texts.push(block.text);
    }
  }
  return new Set(
    texts.flatMap((text) =>
      [...text.matchAll(MERGE_TAG_PATTERN)].map((match) => match[1]),
    ),
  );
}

const absolute = (url: string) =>
  url.startsWith("/") ? `${appUrl()}${url}` : url;

/**
 * A permanent link: the image route signs a fresh S3 URL on every open, so it
 * keeps working in emails read weeks later.
 */
const emailImageUrl = (key: string) =>
  `${appUrl()}/api/s3/image?presentation=raw&key=${encodeURIComponent(key)}`;

/** Shapes blocks for services/templates/announcement.html. */
export function toTemplateBlocks(
  blocks: EmailBlock[],
  values: MergeTagValues,
): TemplateBlock[] {
  return blocks.map((block) => {
    switch (block.type) {
      case "heading":
        return { heading: personalize(block.text, values) };
      case "paragraph":
        return { lines: personalize(block.text, values).split("\n") };
      case "image":
        return {
          image: {
            src: emailImageUrl(block.key),
            alt: block.alt,
            href: block.href ? absolute(block.href) : null,
          },
        };
      case "button":
        return { button: { label: block.label, url: absolute(block.url) } };
    }
  });
}

/** The text/plain part of the email, and what the `message` column stores. */
export function toPlainText(blocks: EmailBlock[], values: MergeTagValues) {
  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
        case "paragraph":
          return personalize(block.text, values);
        case "image":
          return block.href ? `${block.alt}: ${absolute(block.href)}` : "";
        case "button":
          return `${block.label}: ${absolute(block.url)}`;
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

/** Rows saved before blocks existed keep the old title, greeting, text and button. */
export function legacyBlocks(row: {
  title: string;
  message: string;
  link_path: string | null;
}): EmailBlock[] {
  const blocks: EmailBlock[] = [
    { id: "title", type: "heading", text: row.title },
    { id: "greeting", type: "paragraph", text: "Hi {first_name}," },
    ...row.message
      .split(/\n+/)
      .filter(Boolean)
      .map((text, index): EmailBlock => ({
        id: `p${index}`,
        type: "paragraph",
        text,
      })),
  ];
  if (row.link_path) {
    blocks.push({
      id: "cta",
      type: "button",
      label: "Open RefreeG",
      url: row.link_path,
    });
  }
  return blocks;
}
