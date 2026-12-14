"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FieldError } from "@/components/ui/field-error";
import { useValidator } from "@/hooks/use-validator";
import {
  COMMENT_MAX_LENGTH,
  commentSchema,
  type CommentFormValues,
} from "@/lib/schemas/comment.schema";
import type { EditCommentFormProps } from "@/types/comment-types";

export function EditCommentForm({
  initialContent,
  onSave,
  onCancel,
  isPending = false,
  errorMessage,
}: EditCommentFormProps) {
  const [form, setForm] = useState<CommentFormValues>({
    content: initialContent,
  });
  const { errors, validate, clearError } = useValidator({
    store: form,
    schema: commentSchema,
  });

  const setFormFields = <K extends keyof CommentFormValues>(
    key: K,
    value: CommentFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    clearError(key);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    if (isPending) return;
    await onSave(form.content.trim());
  };

  return (
    <form onSubmit={handleSubmit} className="mt-2 space-y-2">
      <Textarea
        value={form.content}
        onChange={(event) => setFormFields("content", event.target.value)}
        rows={3}
        maxLength={COMMENT_MAX_LENGTH}
        className="resize-none bg-surface text-sm"
        autoFocus
      />
      <FieldError message={errors.content ?? errorMessage ?? undefined} />
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="ink"
          size="sm"
          disabled={
            isPending ||
            !form.content.trim() ||
            form.content.trim() === initialContent.trim()
          }
        >
          {isPending ? "Saving..." : "Save Changes"}
        </Button>
        <Button
          type="button"
          variant="surface"
          size="sm"
          onClick={onCancel}
          disabled={isPending}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
