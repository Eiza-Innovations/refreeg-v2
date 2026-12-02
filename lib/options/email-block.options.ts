import type { Option } from "@/types/options";

/** Content blocks an admin can add to an announcement. */
export const emailBlockOptions = [
  { label: "Heading", value: "heading" },
  { label: "Paragraph", value: "paragraph" },
  { label: "Image", value: "image" },
  { label: "Button", value: "button" },
] as const satisfies readonly Option[];
