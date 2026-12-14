import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CreateDonationCommentInput } from "@/types/comment-types";

const MAX_AUTHOR_NAME_LENGTH = 120;

function resolveDonationCommentAuthor(input: CreateDonationCommentInput): {
  userId: string | null;
  authorName: string;
} {
  // Anonymous donors must never have their account linked on the public comment row.
  if (input.isAnonymous) {
    return { userId: null, authorName: "Anonymous" };
  }

  const cleanName = input.donorName?.trim().slice(0, MAX_AUTHOR_NAME_LENGTH);
  return {
    userId: input.userId || null,
    authorName: cleanName || "Supporter",
  };
}

/**
 * Turns a completed donation's optional message into a real `comments` row
 * linked via `donation_id` (unique), so donors appear in the comment thread
 * and creators/supporters can reply and heart them. Idempotent on `donation_id`.
 */
export async function createCommentFromDonation(
  input: CreateDonationCommentInput,
) {
  const content = input.message?.trim();
  if (!content) return null;

  const { userId, authorName } = resolveDonationCommentAuthor(input);
  const timestamp = input.createdAt ?? new Date();

  try {
    return await prisma.comments.create({
      data: {
        cause_id: input.causeId,
        user_id: userId,
        author_name: authorName,
        donation_id: input.donationId,
        content,
        parent_id: null,
        is_edited: false,
        created_at: timestamp,
        updated_at: timestamp,
      },
      select: { id: true, donation_id: true },
    });
  } catch (error) {
    // P2002 means webhook + verify (or a backfill re-run) already created this donor comment.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return null;
    }
    throw error;
  }
}
