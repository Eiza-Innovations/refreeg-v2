import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { mapUserToCommentUser } from "@/lib/comments/map-comment-user";
import type {
  Comment,
  CommentRowWithUser,
  EnrichCommentsOptions,
  ToggleCommentLikeResult,
} from "@/types/comment-types";

export const COMMENT_USER_SELECT = {
  id: true,
  fullName: true,
  profilePhoto: true,
  username: true,
} as const;

export async function resolveCauseOwnerId(
  causeId: string,
  knownOwnerId?: string | null,
): Promise<string | null> {
  if (knownOwnerId !== undefined) return knownOwnerId;
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { userId: true },
  });
  return cause?.userId ?? null;
}

/**
 * Enriches raw `comments` rows with donor status, creator status, heart counts,
 * current-user heart state, and normalized author profiles in batched queries.
 */
export async function enrichCauseComments(
  rows: CommentRowWithUser[],
  options: EnrichCommentsOptions,
): Promise<Comment[]> {
  if (rows.length === 0) return [];

  const commentIds = rows.map((row) => row.id);
  const authorUserIds = Array.from(
    new Set(
      rows
        .map((row) => row.user_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const [causeOwnerId, signedInDonors, likeCounts, userLikes] =
    await Promise.all([
      resolveCauseOwnerId(options.causeId, options.causeOwnerId),
      authorUserIds.length > 0
        ? prisma.donation.findMany({
            where: {
              causeId: options.causeId,
              status: "completed",
              userId: { in: authorUserIds },
            },
            select: { userId: true },
            distinct: ["userId"],
          })
        : Promise.resolve([]),
      prisma.comment_likes.groupBy({
        by: ["comment_id"],
        where: { comment_id: { in: commentIds } },
        _count: { id: true },
      }),
      options.currentUserId
        ? prisma.comment_likes.findMany({
            where: {
              comment_id: { in: commentIds },
              user_id: options.currentUserId,
            },
            select: { comment_id: true },
          })
        : Promise.resolve([]),
    ]);

  const donorUserSet = new Set(
    signedInDonors
      .map((donor) => donor.userId)
      .filter((id): id is string => Boolean(id)),
  );
  const likeCountMap = new Map(
    likeCounts.map((entry) => [entry.comment_id, entry._count.id]),
  );
  const likedByMeSet = new Set(userLikes.map((entry) => entry.comment_id));

  return rows.map((row) => ({
    id: row.id,
    cause_id: row.cause_id,
    user_id: row.user_id,
    author_name: row.author_name ?? null,
    donation_id: row.donation_id ?? null,
    is_donor: Boolean(
      row.donation_id || (row.user_id && donorUserSet.has(row.user_id)),
    ),
    is_creator: Boolean(causeOwnerId && row.user_id === causeOwnerId),
    likes_count: likeCountMap.get(row.id) ?? 0,
    liked_by_me: likedByMeSet.has(row.id),
    content: row.content,
    parent_id: row.parent_id,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
    is_edited: Boolean(row.is_edited),
    user: mapUserToCommentUser(row.user, row.author_name),
    ...(options.replyCountMap
      ? { replies_count: options.replyCountMap.get(row.id) ?? 0 }
      : {}),
  }));
}

/**
 * Atomically toggles a heart/like on a cause comment or reply.
 * Returns null if the target comment does not exist.
 */
export async function toggleCommentLikeCore(
  commentId: string,
  userId: string,
): Promise<ToggleCommentLikeResult | null> {
  const target = await prisma.comments.findUnique({
    where: { id: commentId },
    select: { id: true },
  });
  if (!target) return null;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.comment_likes.findUnique({
      where: {
        comment_id_user_id: { comment_id: commentId, user_id: userId },
      },
      select: { id: true },
    });

    let liked = false;
    if (existing) {
      await tx.comment_likes.delete({ where: { id: existing.id } });
    } else {
      try {
        await tx.comment_likes.create({
          data: { comment_id: commentId, user_id: userId },
        });
        liked = true;
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          liked = true;
        } else {
          throw error;
        }
      }
    }

    const likes_count = await tx.comment_likes.count({
      where: { comment_id: commentId },
    });

    return { liked, likes_count };
  });
}
