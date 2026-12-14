"use client";

import { useState } from "react";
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
import type { CommentFormProps } from "@/types/comment-types";

export function CommentForm({
  causeId,
  onCommentAdded,
  entityType = "cause",
}: CommentFormProps) {
  const [form, setForm] = useState<CommentFormValues>({ content: "" });
  const { errors, validate, clearError } = useValidator({
    store: form,
    schema: commentSchema,
  });
  const createMutation = useCreateCommentMutation();

  const setFormFields = <K extends keyof CommentFormValues>(
    key: K,
    value: CommentFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    clearError(key);
    if (createMutation.error) createMutation.reset();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    if (createMutation.isPending) return;

    createMutation.mutate(
      { causeId, content: form.content.trim(), entityType },
      {
        onSuccess: (created) => {
          onCommentAdded(created);
          setForm({ content: "" });
        },
      },
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <Textarea
        placeholder="Share words of support or ask the creator a question..."
        value={form.content}
        onChange={(event) => setFormFields("content", event.target.value)}
        rows={3}
        maxLength={COMMENT_MAX_LENGTH}
        className="resize-none bg-surface"
      />
      <FieldError message={errors.content ?? createMutation.error?.message} />
      <div className="flex justify-end">
        <Button
          type="submit"
          variant="ink"
          disabled={createMutation.isPending || !form.content.trim()}
        >
          {createMutation.isPending ? "Posting..." : "Post Comment"}
        </Button>
      </div>
    </form>
  );
}
