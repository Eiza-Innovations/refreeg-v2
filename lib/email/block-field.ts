import { emailBlockOptions } from "@/lib/options/email-block.options";
import type { EmailBlock, EmailBlockType } from "@/types/email-types";

/** DOM id for one input inside a block, unique even when blocks are reordered. */
export const blockFieldId = (blockId: string, name: string) =>
  `block-${blockId}-${name}`;

/** Key the form validator uses for a block's error, such as `blocks.2.url`. */
export const blockErrorKey = (index: number, name: string) =>
  `blocks.${index}.${name}`;

/** The name admins see for a block type, such as "Paragraph". */
export const blockLabel = (type: EmailBlockType) =>
  emailBlockOptions.find((option) => option.value === type)?.label ?? type;

/** An empty block of the given type; pass `id` where server and browser must agree. */
export const newBlock = (
  type: EmailBlockType,
  id = crypto.randomUUID(),
): EmailBlock => {
  switch (type) {
    case "heading":
    case "paragraph":
      return { id, type, text: "" };
    case "image":
      return { id, type, key: "", alt: "", href: "" };
    case "button":
      return { id, type, label: "", url: "" };
  }
};
