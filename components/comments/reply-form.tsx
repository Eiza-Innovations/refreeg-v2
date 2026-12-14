"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FieldError } from "@/components/ui/field-error";
import { useValidator } from "@/hooks/use-validator";
import { useCreateCommentMutation } from "@/hooks/use-comments";
import {
  COMMENT_MAX_LENGTH,
  commentSchema,
  type CommentFormValues,
} from "@/lib/schemas/comment.schema";
import type { ReplyFormProps } from "@/types/comment-types";

export function ReplyForm({
  causeId,
  parentId,
  onReplyAdded,
  onCancel,
  initialMention,
  entityType = "cause",
  autoOpen = false,
}: ReplyFormProps) {
  const [form, setForm] = useState<CommentFormValues>({
    content: initialMention ? `@${initialMention} ` : "",
  });
  const [isReplying, setIsReplying] = useState(autoOpen);
  const { errors, validate, clearError } = useValidator({
    store: form,
    schema: commentSchema,
  });
  const createMutation = useCreateCommentMutation();

  useEffect(() => {
    if (autoOpen) {
      setIsReplying(true);
      if (initialMention) {
        setForm({ content: `@${initialMention} ` });
      }
    }
  }, [autoOpen, initialMention]);

  const setFormFields = <K extends keyof CommentFormValues>(
    key: K,
    value: CommentFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    clearError(key);
    if (createMutation.error) createMutation.reset();
  };

  const handleClose = () => {
    setIsReplying(false);
    setForm({ content: "" });
    onCancel?.();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    if (createMutation.isPending) return;

    createMutation.mutate(
      {
        causeId,
        parentId,
        content: form.content.trim(),
        entityType,
      },
      {
        onSuccess: (created) => {
          onReplyAdded(created);
          setForm({ content: "" });
          setIsReplying(false);
        },
      },
    );
  };

  if (!isReplying) return null;

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-2">
      <Textarea
        placeholder="Write a reply..."
        value={form.content}
        onChange={(event) => setFormFields("content", event.target.value)}
        rows={2}
        maxLength={COMMENT_MAX_LENGTH}
        className="resize-none bg-surface text-sm"
        autoFocus
      />
      <FieldError message={errors.content ?? createMutation.error?.message} />
      <div className="flex items-center gap-2">
        <Button
          type="submit"
          variant="ink"
          size="sm"
          disabled={createMutation.isPending || !form.content.trim()}
        >
          {createMutation.isPending ? "Posting..." : "Post Reply"}
        </Button>
        <Button
          type="button"
          variant="surface"
          size="sm"
          onClick={handleClose}
          disabled={createMutation.isPending}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
