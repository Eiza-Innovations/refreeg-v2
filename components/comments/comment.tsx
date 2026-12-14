"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { FieldError } from "@/components/ui/field-error";
import { P, Small, Span } from "@/components/marketing/Typography";
import { CommentActionsBar } from "./comment-actions-bar";
import { CommentAvatar } from "./comment-avatar";
import { DeleteCommentDialog } from "./delete-comment-dialog";
import { EditCommentForm } from "./edit-comment-form";
import { ReplyForm } from "./reply-form";
import {
  commentRepliesQueryKey,
  useCommentReplies,
  useDeleteCommentMutation,
  useToggleCommentLikeMutation,
  useUpdateCommentMutation,
} from "@/hooks/use-comments";
import type { Comment, CommentItemProps } from "@/types/comment-types";

export function CommentComponent({
  comment,
  causeId,
  currentUserId,
  causeOwnerId,
  onCommentDeleted,
  onCommentUpdated,
  onReplyClick,
  entityType = "cause",
  isReply = false,
}: CommentItemProps) {
  const queryClient = useQueryClient();
  const [displayedComment, setDisplayedComment] = useState<Comment>(comment);
  const [showReplies, setShowReplies] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isReplyBoxOpen, setIsReplyBoxOpen] = useState(false);
  const [replyMention, setReplyMention] = useState<string | undefined>();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [repliesCount, setRepliesCount] = useState(comment.replies_count ?? 0);
  const [likesCount, setLikesCount] = useState(comment.likes_count ?? 0);
  const [likedByMe, setLikedByMe] = useState(Boolean(comment.liked_by_me));

  const isCause = entityType === "cause";
  const isOwner = Boolean(
    currentUserId && displayedComment.user_id === currentUserId,
  );
  const isCreator = Boolean(
    displayedComment.is_creator ||
    (causeOwnerId && displayedComment.user_id === causeOwnerId),
  );
  const authorName =
    displayedComment.user.full_name ||
    displayedComment.author_name ||
    "Anonymous";
  const profileHref = displayedComment.user.username
    ? `/${displayedComment.user.username}`
    : null;
  const canReply =
    Boolean(currentUserId) && !displayedComment.id.startsWith("signer-");

  const repliesQuery = useCommentReplies(
    displayedComment.id,
    entityType,
    showReplies && !isReply,
  );
  const updateMutation = useUpdateCommentMutation();
  const deleteMutation = useDeleteCommentMutation();
  const likeMutation = useToggleCommentLikeMutation();

  const handleToggleLike = () => {
    if (!currentUserId || !isCause || likeMutation.isPending) return;
    const prevLiked = likedByMe;
    const prevCount = likesCount;
    setLikedByMe(!prevLiked);
    setLikesCount(Math.max(0, prevCount + (prevLiked ? -1 : 1)));

    likeMutation.mutate(
      { commentId: displayedComment.id },
      {
        onSuccess: (result) => {
          setLikedByMe(result.liked);
          setLikesCount(result.likes_count);
        },
        onError: () => {
          setLikedByMe(prevLiked);
          setLikesCount(prevCount);
        },
      },
    );
  };

  const handleSaveEdit = async (content: string) => {
    updateMutation.mutate(
      { commentId: displayedComment.id, content, entityType },
      {
        onSuccess: (updated) => {
          const merged = { ...displayedComment, ...updated };
          setDisplayedComment(merged);
          onCommentUpdated?.(merged);
          setIsEditing(false);
        },
      },
    );
  };

  const handleConfirmDelete = () => {
    deleteMutation.mutate(
      { commentId: displayedComment.id, entityType },
      {
        onSuccess: () => {
          setDeleteDialogOpen(false);
          onCommentDeleted(displayedComment.id);
        },
      },
    );
  };

  const handleReplyAdded = () => {
    setRepliesCount((count) => count + 1);
    setShowReplies(true);
    setIsReplyBoxOpen(false);
    setReplyMention(undefined);
  };

  const replies = repliesQuery.data ?? [];

  return (
    <div
      className={
        isReply ? "pt-3" : "border-b border-hairline pb-5 last:border-b-0"
      }
    >
      <div className="flex gap-3">
        <CommentAvatar
          name={authorName}
          photo={displayedComment.user.profile_photo}
          href={profileHref}
          size={isReply ? "sm" : "md"}
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {profileHref ? (
              <Link
                href={profileHref}
                className="text-sm font-semibold text-ink hover:underline"
              >
                {authorName}
              </Link>
            ) : (
              <Span className="text-sm font-semibold text-ink">
                {authorName}
              </Span>
            )}

            {displayedComment.is_donor && (
              <Badge variant="forest" className="px-2 py-0 text-[11px]">
                Donor
              </Badge>
            )}
            {isCreator && (
              <Badge variant="live" className="px-2 py-0 text-[11px]">
                Creator
              </Badge>
            )}

            <Small className="text-xs text-ink/55">
              {formatDistanceToNow(new Date(displayedComment.created_at), {
                addSuffix: true,
              })}
              {displayedComment.is_edited && " · edited"}
            </Small>
          </div>

          {isEditing ? (
            <EditCommentForm
              initialContent={displayedComment.content}
              onSave={handleSaveEdit}
              onCancel={() => {
                setIsEditing(false);
                updateMutation.reset();
              }}
              isPending={updateMutation.isPending}
              errorMessage={updateMutation.error?.message}
            />
          ) : (
            <P className="mt-1.5 whitespace-pre-wrap break-words text-sm text-ink/90">
              {displayedComment.content}
            </P>
          )}

          <CommentActionsBar
            isCause={isCause}
            isReply={isReply}
            isOwner={isOwner}
            isEditing={isEditing}
            canReply={canReply}
            isSignedIn={Boolean(currentUserId)}
            likedByMe={likedByMe}
            likesCount={likesCount}
            likePending={likeMutation.isPending}
            repliesCount={repliesCount}
            showReplies={showReplies}
            onToggleLike={handleToggleLike}
            onReply={() => {
              if (isReply && onReplyClick) {
                onReplyClick(authorName);
              } else {
                setReplyMention(undefined);
                setIsReplyBoxOpen((open) => !open);
              }
            }}
            onToggleReplies={() => setShowReplies((open) => !open)}
            onEdit={() => setIsEditing(true)}
            onDelete={() => setDeleteDialogOpen(true)}
          />

          {!isReply && canReply && isReplyBoxOpen && (
            <ReplyForm
              causeId={causeId}
              parentId={displayedComment.id}
              onReplyAdded={handleReplyAdded}
              onCancel={() => {
                setIsReplyBoxOpen(false);
                setReplyMention(undefined);
              }}
              initialMention={replyMention}
              entityType={entityType}
              autoOpen
            />
          )}
        </div>
      </div>

      {!isReply && showReplies && (
        <div className="ml-8 mt-3 space-y-2 border-l-2 border-hairline pl-4 sm:ml-12">
          {repliesQuery.isLoading && (
            <Small className="block py-2 text-xs text-ink/55">
              Loading replies...
            </Small>
          )}
          <FieldError message={repliesQuery.error?.message} />
          {replies.map((reply) => (
            <CommentComponent
              key={reply.id}
              comment={reply}
              causeId={causeId}
              currentUserId={currentUserId}
              causeOwnerId={causeOwnerId}
              entityType={entityType}
              isReply
              onReplyClick={(targetName) => {
                setReplyMention(targetName);
                setIsReplyBoxOpen(true);
              }}
              onCommentUpdated={(updatedReply) => {
                const key = commentRepliesQueryKey(
                  displayedComment.id,
                  entityType,
                );
                queryClient.setQueryData<Comment[]>(key, (current) =>
                  current?.map((r) =>
                    r.id === updatedReply.id ? updatedReply : r,
                  ),
                );
              }}
              onCommentDeleted={(deletedId) => {
                const key = commentRepliesQueryKey(
                  displayedComment.id,
                  entityType,
                );
                queryClient.setQueryData<Comment[]>(key, (current) =>
                  current?.filter((r) => r.id !== deletedId),
                );
                setRepliesCount((count) => Math.max(0, count - 1));
              }}
            />
          ))}
        </div>
      )}

      <DeleteCommentDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          setDeleteDialogOpen(open);
          if (!open) deleteMutation.reset();
        }}
        onConfirm={handleConfirmDelete}
        isPending={deleteMutation.isPending}
        errorMessage={deleteMutation.error?.message}
      />
    </div>
  );
}
