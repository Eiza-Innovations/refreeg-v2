"use client";

import { Heart, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Span } from "@/components/marketing/Typography";
import type { CommentActionsBarProps } from "@/types/comment-types";

export function CommentActionsBar({
  isCause,
  isReply,
  isOwner,
  isEditing,
  canReply,
  isSignedIn,
  likedByMe,
  likesCount,
  likePending,
  repliesCount,
  showReplies,
  onToggleLike,
  onReply,
  onToggleReplies,
  onEdit,
  onDelete,
}: CommentActionsBarProps) {
  const replyLabel = repliesCount === 1 ? "reply" : "replies";

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1">
      {isCause && (
        <Button
          type="button"
          variant="bare"
          size="bare"
          onClick={onToggleLike}
          disabled={!isSignedIn || likePending}
          aria-pressed={likedByMe}
          title={isSignedIn ? "Heart comment" : "Sign in to heart"}
          className={`h-7 gap-1.5 rounded-md px-2 text-xs hover:bg-warm-neutral ${
            likedByMe
              ? "text-rust hover:text-rust"
              : "text-ink/60 hover:text-rust"
          }`}
        >
          <Heart
            className={`h-3.5 w-3.5 ${likedByMe ? "fill-rust text-rust" : ""}`}
          />
          {likesCount > 0 && <Span className="text-xs">{likesCount}</Span>}
        </Button>
      )}

      {canReply && !isEditing && (
        <Button
          type="button"
          variant="bare"
          size="bare"
          onClick={onReply}
          className="h-7 gap-1 rounded-md px-2 text-xs text-ink/60 hover:bg-warm-neutral hover:text-ink"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Reply
        </Button>
      )}

      {!isReply && repliesCount > 0 && (
        <Button
          type="button"
          variant="bare"
          size="bare"
          onClick={onToggleReplies}
          className="h-7 rounded-md px-2 text-xs font-medium text-forest hover:bg-warm-neutral hover:text-forest"
        >
          {showReplies
            ? `Hide ${replyLabel}`
            : `View ${repliesCount} ${replyLabel}`}
        </Button>
      )}

      {isOwner && !isEditing && (
        <>
          <Button
            type="button"
            variant="bare"
            size="bare"
            onClick={onEdit}
            className="h-7 gap-1 rounded-md px-2 text-xs text-ink/60 hover:bg-warm-neutral hover:text-ink"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            type="button"
            variant="bare"
            size="bare"
            onClick={onDelete}
            className="h-7 gap-1 rounded-md px-2 text-xs text-ink/60 hover:bg-warm-neutral hover:text-rust"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </>
      )}
    </div>
  );
}
