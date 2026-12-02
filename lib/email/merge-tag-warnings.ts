import {
  emailMergeTagOptions,
  mergeTagAudiences,
} from "@/lib/options/email-merge-tag.options";
import type { EmailMergeTag } from "@/types/email-types";

/** Labels of used tags that are mostly empty for the chosen base audience. */
export const mismatchedTags = (tags: Set<string>, audience: string) =>
  emailMergeTagOptions
    .filter((option) => {
      const audiences = mergeTagAudiences[option.value as EmailMergeTag];
      return (
        tags.has(option.value) && audiences && !audiences.includes(audience)
      );
    })
    .map((option) => option.label);
