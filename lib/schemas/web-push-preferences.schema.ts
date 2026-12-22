import { z } from "zod";

export const webPushPreferencesSchema = z
  .object({
    new_campaigns: z.boolean(),
    campaign_funding: z.boolean(),
    wishlist_activity: z.boolean(),
    campaign_updates: z.boolean(),
    product_news: z.boolean(),
    quiet_hours: z.boolean(),
  })
  .partial()
  .strict();
