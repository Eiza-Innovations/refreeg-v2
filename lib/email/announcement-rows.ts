import { legacyBlocks } from "@/lib/email/announcement-content";
import { defaultAudienceSpec } from "@/lib/email/audience-spec";
import type { AudienceSpec, EmailAudience } from "@/types/email-audience-types";
import type { EmailBlock } from "@/types/email-types";

/** Upper bound on one announcement's audience, to stay inside the mail plan. */
export const maxRecipients = () =>
  Number(process.env.ANNOUNCEMENT_MAX_RECIPIENTS) || 10_000;

export const overCapMessage = (count: number) =>
  `This audience has ${count.toLocaleString()} people, over the limit of ${maxRecipients().toLocaleString()} per announcement`;

/** Blocks for a stored row; rows saved before blocks render from their old fields. */
export const announcementBlocks = (row: {
  title: string;
  message: string;
  link_path: string | null;
  blocks: unknown;
}) => (row.blocks as EmailBlock[] | null) ?? legacyBlocks(row);

/** Audience for a stored row; rows saved before filters use their base group alone. */
export const announcementAudience = (row: {
  audience: string;
  audience_spec: unknown;
}): AudienceSpec => ({
  ...defaultAudienceSpec(),
  base: row.audience as EmailAudience,
  ...(row.audience_spec as Partial<AudienceSpec> | null),
});
