"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Heading, P, Small } from "@/components/marketing/Typography";
import { CommentComponent } from "./comment";
import { CommentForm } from "./comment-form";
import type { Comment, CommentsSectionProps } from "@/types/comment-types";

export function CommentsSection({
  comments,
  causeId,
  currentUserId,
  causeOwnerId,
  onCommentAdded,
  onCommentDeleted,
  entityType = "cause",
}: CommentsSectionProps) {
  const [localComments, setLocalComments] = useState<Comment[]>(comments);

  const handleCommentAdded = (newComment: Comment) => {
    setLocalComments((prev) => [newComment, ...prev]);
    onCommentAdded?.(newComment);
  };

  const handleCommentDeleted = (deletedCommentId: string) => {
    setLocalComments((prev) => prev.filter((c) => c.id !== deletedCommentId));
    onCommentDeleted?.(deletedCommentId);
  };

  const handleCommentUpdated = (updatedComment: Comment) => {
    setLocalComments((prev) =>
      prev.map((c) => (c.id === updatedComment.id ? updatedComment : c)),
    );
  };

  return (
    <div className="space-y-6">
      {currentUserId ? (
        <div>
          <Heading as="h3" size="panel" className="mb-3 font-medium">
            Post a Comment
          </Heading>
          <CommentForm
            causeId={causeId}
            onCommentAdded={handleCommentAdded}
            entityType={entityType}
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-surface p-4">
          <P className="text-sm text-ink/75">
            Sign in to leave a comment, reply to supporters, or heart messages.
          </P>
          <Button asChild variant="ink" size="sm">
            <Link href="/auth/signin">Sign in</Link>
          </Button>
        </div>
      )}

      <div>
        <Heading as="h3" size="panel" className="mb-4 font-medium">
          Recent Comments
        </Heading>

        {localComments.length > 0 ? (
          <div className="space-y-5">
            {localComments.map((comment) => (
              <CommentComponent
                key={comment.id}
                comment={comment}
                causeId={causeId}
                currentUserId={currentUserId}
                causeOwnerId={causeOwnerId}
                onCommentDeleted={handleCommentDeleted}
                onCommentUpdated={handleCommentUpdated}
                entityType={entityType}
              />
            ))}
          </div>
        ) : (
          <div className="py-8 text-center">
            <P className="text-ink/60">No comments yet</P>
            {currentUserId && (
              <Small className="mt-1 block text-ink/50">
                Be the first to share words of support
              </Small>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
