import { z } from "zod";

export const petitionDecisionSchema = z.object({
  petitionId: z.string().uuid("Invalid petition"),
  status: z.enum(["approved", "rejected"], {
    errorMap: () => ({ message: "Invalid decision" }),
  }),
  rejectionReason: z
    .string()
    .trim()
    .max(500, "Keep the reason under 500 characters")
    .optional(),
});
