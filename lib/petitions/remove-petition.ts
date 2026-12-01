import { prisma } from "@/lib/prisma";
import {
  buildAnonymizedEmail,
  DATA_RETENTION_POLICY,
} from "@/lib/config/retention";

const SCRUBBED_TITLE = "[Removed petition]";
const SCRUBBED_DESCRIPTION = "This petition was removed.";

export interface RemovePetitionOptions {
  /** Who triggered the soft delete: "owner" | "admin" | "account-deletion". */
  deletedBy?: string;
  /** Free-text reason (moderation, takedown, erasure, etc.). */
  deletedReason?: string;
}

/**
 * Soft-deletes a petition instead of hard-deleting it, so historical signature
 * counts and analytics stay stable (Ticket 13).
 *
 * What happens:
 *  1. Every signature row is KEPT but anonymized the same way donations are on
 *     account erasure — name/email replaced with placeholders, message and
 *     receipt_url nulled, user_id nulled, is_anonymous flagged. This includes
 *     paid signatures (amount > 0), which the old hard-delete path threw away.
 *  2. The petition row itself is tombstoned (deleted_at / deleted_by /
 *     deleted_reason) and its title, description and media are scrubbed.
 *  3. Comments, sections and edit drafts attached to the petition are removed
 *     (they are author PII / drafts, not analytics metrics). Signatures are the
 *     metric being preserved and are never touched beyond anonymization.
 *
 * Public and owner queries filter on `deleted_at`; analytics queries do not.
 * The caller must already have checked ownership.
 */
export async function removePetition(
  petitionId: string,
  options: RemovePetitionOptions = {},
): Promise<void> {
  const deletedBy = options.deletedBy ?? "owner";
  const anonymizedName = DATA_RETENTION_POLICY.DELETED_ACCOUNT_DISPLAY_NAME;
  const anonymizedEmail = buildAnonymizedEmail(petitionId);
  const now = new Date();

  await prisma.$transaction([
    // 1. Anonymize every signature on this petition (keep the rows).
    prisma.signatures.updateMany({
      where: { petition_id: petitionId },
      data: {
        user_id: null,
        name: anonymizedName,
        email: anonymizedEmail,
        message: null,
        receipt_url: null,
        is_anonymous: true,
      },
    }),
    // 2. Scrub the petition's own PII/media and tombstone it.
    prisma.petitions.update({
      where: { id: petitionId },
      data: {
        title: SCRUBBED_TITLE,
        description: SCRUBBED_DESCRIPTION,
        image: null,
        multimedia: [],
        video_links: [],
        deleted_at: now,
        deleted_by: deletedBy,
        deleted_reason: options.deletedReason ?? null,
      },
    }),
    // 3. Drop comments / sections / edit drafts (author PII + drafts, not
    //    analytics metrics). Signatures are intentionally NOT deleted.
    prisma.petition_comments.deleteMany({ where: { petition_id: petitionId } }),
    prisma.petition_sections.deleteMany({ where: { petition_id: petitionId } }),
    prisma.petition_edit_sections.deleteMany({
      where: { petition_edit: { original_petition_id: petitionId } },
    }),
    prisma.petition_edits.deleteMany({
      where: { original_petition_id: petitionId },
    }),
  ]);
}
