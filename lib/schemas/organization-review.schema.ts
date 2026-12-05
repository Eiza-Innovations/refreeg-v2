import { z } from "zod";

export const organizationReviewSchema = z
  .object({
    id: z.string().min(1),
    decision: z.enum(["approve", "reject"]),
    note: z
      .string()
      .trim()
      .max(500, "Keep the note under 500 characters")
      .optional(),
  })
  .refine((value) => value.decision === "approve" || !!value.note, {
    message: "Add a note saying what the organisation needs to fix",
    path: ["note"],
  });

export type OrganizationReviewInput = z.infer<typeof organizationReviewSchema>;
