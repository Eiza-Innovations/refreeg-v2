import { z } from "zod";

export const shortLinkSchema = z.object({
  entityId: z.string().uuid(),
  entityType: z.enum(["cause", "petition"]),
});

export type ShortLinkTarget = z.infer<typeof shortLinkSchema>;
