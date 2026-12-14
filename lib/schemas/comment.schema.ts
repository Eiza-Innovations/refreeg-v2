import { z } from "zod";

export const COMMENT_MAX_LENGTH = 2000;

export const commentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Please write a comment before posting")
    .max(
      COMMENT_MAX_LENGTH,
      `Comment cannot exceed ${COMMENT_MAX_LENGTH} characters`,
    ),
});

export type CommentFormValues = z.infer<typeof commentSchema>;
