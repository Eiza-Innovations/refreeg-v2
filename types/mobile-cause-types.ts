import type { Cause, Prisma } from "@prisma/client";
import type { mobileCauseInclude } from "@/lib/causes/mobile-cause-detail";

/** Columns the shared Prisma client never returns. */
type PrivateCauseColumn =
  "reconstruction_note" | "recovered_owner_email" | "recovery_email_sent_at";

export type MobileCauseRecord = Omit<Cause, PrivateCauseColumn>;

export type MobileCauseRow = Omit<
  Prisma.CauseGetPayload<{ include: typeof mobileCauseInclude }>,
  PrivateCauseColumn
>;

export type MobileCauseEditBody = {
  title?: string;
  category?: string;
  description?: string;
  goal?: number | string | null;
  coverImageS3Key?: string;
  multimediaS3Keys?: string[];
  video_links?: string[];
  summary?: string;
  location?: string;
  startDate?: string | null;
  endDate?: string | null;
  sections?: { heading?: unknown; description?: unknown }[];
};

export type MobileCauseSchedule = {
  startDate: Date | null;
  endDate: Date | null;
  daysActive: number | null;
};
