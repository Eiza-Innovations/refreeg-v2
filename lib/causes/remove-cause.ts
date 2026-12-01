import { prisma } from "@/lib/prisma";

/** Thrown when a campaign cannot be removed, with a message fit to show. */
export class CauseDeleteBlockedError extends Error {}

export interface RemoveCauseOptions {
  /** Who triggered the soft delete: "owner" | "admin" | "account-deletion". */
  deletedBy?: string;
  /** Free-text reason (moderation, takedown, erasure, etc.). */
  deletedReason?: string;
}

/**
 * Soft-deletes an unfunded campaign instead of hard-deleting it, so funnel
 * events and share data survive and historical analytics stay stable (Ticket 14).
 *
 * A campaign that received money (donations or crypto) is NEVER deleted —
 * `CauseDeleteBlockedError` is thrown, same guard as before.
 *
 * What happens for a deletable campaign:
 *  - The cause row is tombstoned (deleted_at / deleted_by / deleted_reason) and
 *    its title, description, summary, location, FAQs, media and trust score
 *    are scrubbed.
 *  - Comments, follows, sections and edit drafts are removed (author PII /
 *    drafts). `campaign_follows` carry an email so they are dropped too.
 *  - `cause_shares` and `campaign_funnel_events` are intentionally NOT deleted:
 *    they feed historical share / drop-off analytics. The funnel-events
 *    relation no longer cascades on the cause (Ticket 14), and the cause row
 *    stays (tombstoned) so both FKs remain valid.
 *
 * The caller must already have checked ownership.
 */
export async function removeCause(
  causeId: string,
  options: RemoveCauseOptions = {},
): Promise<void> {
  const deletedBy = options.deletedBy ?? "owner";
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const [donations, cryptoDonations] = await Promise.all([
      tx.donation.count({ where: { causeId } }),
      tx.crypto_donations.count({ where: { cause_id: causeId } }),
    ]);
    if (donations + cryptoDonations > 0) {
      throw new CauseDeleteBlockedError(
        "This campaign has received donations, so it can't be deleted. Contact support if it needs to be removed.",
      );
    }

    // Drop author-PII / draft rows attached to the cause.
    await tx.comments.deleteMany({ where: { cause_id: causeId } });
    await tx.campaign_follows.deleteMany({ where: { cause_id: causeId } });
    await tx.cause_sections.deleteMany({ where: { cause_id: causeId } });
    await tx.cause_edit_sections.deleteMany({
      where: { cause_edit: { original_cause_id: causeId } },
    });
    await tx.cause_edits.deleteMany({ where: { original_cause_id: causeId } });

    // Scrub the cause's own PII/media and tombstone it (keep the row).
    await tx.cause.update({
      where: { id: causeId },
      data: {
        title: "[Removed campaign]",
        description: "This campaign was removed.",
        summary: null,
        location: null,
        faqs: [],
        image: null,
        multimedia: null,
        videoLinks: [],
        trust_score: null,
        deleted_at: now,
        deleted_by: deletedBy,
        deleted_reason: options.deletedReason ?? null,
      },
    });

    // NOTE: cause_shares and campaign_funnel_events are intentionally left in
    // place — they are the historical analytics we are preserving (Ticket 14).
  });
}
