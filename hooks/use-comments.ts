"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Comment,
  CommentEntityType,
  CreateCommentPayload,
  DeleteCommentPayload,
  ToggleCommentLikePayload,
  ToggleCommentLikeResult,
  UpdateCommentPayload,
} from "@/types/comment-types";

async function parseJsonOrThrow<T>(
  response: Response,
  fallbackMessage: string,
): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data?.error === "string" && data.error.trim()
        ? data.error
        : fallbackMessage;
    throw new Error(message);
  }
  return data as T;
}

export function commentRepliesQueryKey(
  parentId: string,
  entityType: CommentEntityType,
) {
  return ["comment-replies", entityType, parentId] as const;
}

export function useCommentReplies(
  parentId: string,
  entityType: CommentEntityType,
  enabled: boolean,
) {
  return useQuery<Comment[], Error>({
    queryKey: commentRepliesQueryKey(parentId, entityType),
    enabled,
    queryFn: async () => {
      const params = new URLSearchParams({ parentId, entityType });
      const response = await fetch(
        `/api/comments/replies?${params.toString()}`,
      );
      return parseJsonOrThrow<Comment[]>(response, "Failed to load replies");
    },
  });
}

export function useCreateCommentMutation() {
  const queryClient = useQueryClient();

  return useMutation<Comment, Error, CreateCommentPayload>({
    mutationFn: async (payload) => {
      const response = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return parseJsonOrThrow<Comment>(response, "Failed to post comment");
    },
    onSuccess: (created, variables) => {
      if (variables.parentId) {
        const key = commentRepliesQueryKey(
          variables.parentId,
          variables.entityType ?? "cause",
        );
        queryClient.setQueryData<Comment[]>(key, (current) => {
          if (!current) return [created];
          if (current.some((item) => item.id === created.id)) return current;
          return [...current, created];
        });
      }
    },
  });
}

export function useUpdateCommentMutation() {
  return useMutation<Comment, Error, UpdateCommentPayload>({
    mutationFn: async ({ commentId, content, entityType }) => {
      const params = new URLSearchParams({
        entityType: entityType ?? "cause",
      });
      const response = await fetch(
        `/api/comments/${commentId}?${params.toString()}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        },
      );
      return parseJsonOrThrow<Comment>(response, "Failed to update comment");
    },
  });
}

export function useDeleteCommentMutation() {
  return useMutation<{ success: boolean }, Error, DeleteCommentPayload>({
    mutationFn: async ({ commentId, entityType }) => {
      const params = new URLSearchParams({
        entityType: entityType ?? "cause",
      });
      const response = await fetch(
        `/api/comments/${commentId}?${params.toString()}`,
        { method: "DELETE" },
      );
      return parseJsonOrThrow<{ success: boolean }>(
        response,
        "Failed to delete comment",
      );
    },
  });
}

export function useToggleCommentLikeMutation() {
  return useMutation<ToggleCommentLikeResult, Error, ToggleCommentLikePayload>({
    mutationFn: async ({ commentId }) => {
      const response = await fetch(`/api/comments/${commentId}/like`, {
        method: "POST",
      });
      return parseJsonOrThrow<ToggleCommentLikeResult>(
        response,
        "Failed to update heart",
      );
    },
  });
}
