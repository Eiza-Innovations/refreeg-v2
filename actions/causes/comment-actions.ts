import { prisma } from "@/lib/prisma";
import type { Comment } from "@/types/comment-types";
import { recordEventCore as recordEvent } from "@/lib/rewards/reward-core";
import {
  COMMENT_USER_SELECT,
  enrichCauseComments,
  toggleCommentLikeCore,
} from "@/lib/comments/comment-service";
import { rankCommentsForFeed } from "@/lib/comments/rank-comments";
import { sendNewCommentEmail } from "@/services/mail";

export async function createComment(
  causeId: string,
  userId: string | null,
  content: string,
  parentId?: string,
) {
  if (!userId) throw new Error("You must be signed in to comment");
  const dbUserId = userId;

  const comment = await prisma.comments.create({
    data: {
      cause_id: causeId,
      user_id: dbUserId,
      content: content.trim(),
      parent_id: parentId || null,
      is_edited: false,
    },
    include: {
      user: { select: COMMENT_USER_SELECT },
    },
  });

  try {
    const recent = await prisma.events.findFirst({
      where: { user_id: dbUserId, event_type: "comment" },
      orderBy: { created_at: "desc" },
      select: { id: true, created_at: true },
    });

    const withinCooldown =
      recent?.created_at &&
      Date.now() - new Date(recent.created_at).getTime() < 60 * 1000;

    if (!withinCooldown) {
      await recordEvent({
        type: "comment",
        userId: dbUserId,
        metadata: {
          cause_id: causeId,
          comment_id: comment.id,
          has_parent: Boolean(parentId),
        },
      });
    }
  } catch (eventError) {
    console.error("Error recording comment event:", eventError);
  }

  try {
    const { eventBus } = await import("@/lib/event-bus");
    eventBus.emit("comment", {
      type: "comment",
      data: comment,
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    console.error("Error emitting comment SSE:", e);
  }

  let causeOwnerId: string | null = null;
  try {
    const causeWithOwner = await prisma.cause.findUnique({
      where: { id: causeId },
      select: {
        title: true,
        userId: true,
        user: { select: { fullName: true, email: true } },
      },
    });
    causeOwnerId = causeWithOwner?.userId ?? null;

    if (causeWithOwner && causeWithOwner.userId !== dbUserId) {
      const ownerEmail = causeWithOwner.user?.email;
      const ownerName = causeWithOwner.user?.fullName || "Campaign Owner";

      if (ownerEmail) {
        const appUrl =
          process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com";
        const commenterName =
          comment.user?.fullName || comment.user?.username || "Someone";

        sendNewCommentEmail({
          to: ownerEmail,
          ownerName,
          commenterName,
          causeTitle: causeWithOwner.title,
          commentText: comment.content,
          causeUrl: `${appUrl}/campaigns/${causeId}`,
        }).catch((err) =>
          console.error("Error sending new comment email:", err),
        );
      }
    }
  } catch (ownerEmailError) {
    console.error(
      "Error fetching cause owner for comment email:",
      ownerEmailError,
    );
  }

  const [enriched] = await enrichCauseComments([comment], {
    causeId,
    causeOwnerId,
    currentUserId: dbUserId,
  });

  return {
    ...enriched,
    replies_count: 0,
  };
}

export async function updateComment(
  commentId: string,
  userId: string,
  content: string,
) {
  const result = await prisma.comments.updateMany({
    where: { id: commentId, user_id: userId },
    data: {
      content: content.trim(),
      is_edited: true,
      updated_at: new Date(),
    },
  });

  if (result.count === 0) {
    throw new Error(
      "Comment not found or you don't have permission to edit it",
    );
  }

  const updated = await prisma.comments.findUnique({
    where: { id: commentId },
    include: {
      user: { select: COMMENT_USER_SELECT },
    },
  });

  if (!updated) throw new Error("Comment not found after update");

  const [enriched] = await enrichCauseComments([updated], {
    causeId: updated.cause_id,
    currentUserId: userId,
  });

  return enriched;
}

export async function deleteComment(commentId: string, userId: string) {
  const result = await prisma.comments.deleteMany({
    where: { id: commentId, user_id: userId },
  });

  if (result.count === 0) {
    throw new Error(
      "Comment not found or you don't have permission to delete it",
    );
  }

  return true;
}

export async function listCommentsForCause(
  causeId: string,
  currentUserId?: string | null,
  causeOwnerId?: string | null,
): Promise<Comment[]> {
  const comments = await prisma.comments.findMany({
    where: { cause_id: causeId, parent_id: null },
    orderBy: { created_at: "desc" },
    take: 200,
    include: {
      user: { select: COMMENT_USER_SELECT },
    },
  });

  const commentIds = comments.map((c) => c.id);
  const replyCounts =
    commentIds.length > 0
      ? await prisma.comments.groupBy({
          by: ["parent_id"],
          where: { parent_id: { in: commentIds } },
          _count: { id: true },
        })
      : [];

  const replyCountMap = new Map(
    replyCounts.map((r) => [r.parent_id, r._count.id]),
  );

  const enriched = await enrichCauseComments(comments, {
    causeId,
    causeOwnerId,
    currentUserId,
    replyCountMap,
  });

  return rankCommentsForFeed(enriched);
}

export async function listRepliesForComment(
  commentId: string,
  currentUserId?: string | null,
): Promise<Comment[]> {
  const replies = await prisma.comments.findMany({
    where: { parent_id: commentId },
    orderBy: { created_at: "asc" },
    take: 100,
    include: {
      user: { select: COMMENT_USER_SELECT },
    },
  });

  if (replies.length === 0) return [];

  const replyIds = replies.map((r) => r.id);
  const nestedCounts = await prisma.comments.groupBy({
    by: ["parent_id"],
    where: { parent_id: { in: replyIds } },
    _count: { id: true },
  });
  const replyCountMap = new Map(
    nestedCounts.map((r) => [r.parent_id, r._count.id]),
  );

  return enrichCauseComments(replies, {
    causeId: replies[0].cause_id,
    currentUserId,
    replyCountMap,
  });
}

export async function toggleCommentLike(commentId: string, userId: string) {
  return toggleCommentLikeCore(commentId, userId);
}
