"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getEmailTriggers,
  setEmailTrigger,
} from "@/actions/admin/email-actions";
import { cancelAnnouncement } from "@/actions/admin/email-announcement-actions";
import {
  getAnnouncement,
  getAnnouncements,
  getAudienceReach,
} from "@/actions/admin/email-announcement-read-actions";
import { previewAnnouncement } from "@/actions/admin/email-announcement-preview-actions";
import type { AudienceSpec } from "@/types/email-audience-types";
import { emailBlockSchema } from "@/lib/schemas/email-announcement.schema";
import { useDebounce } from "@/hooks/use-debounce";
import type { EmailBlock, EmailTriggersResult } from "@/types/email-types";

const POLL_MS = 10_000;
export const ANNOUNCEMENTS_KEY = ["email-announcements"];

export function useEmailTriggers() {
  const query = useQuery({
    queryKey: ["email-triggers"],
    queryFn: getEmailTriggers,
  });
  const result = query.data;
  return {
    triggers: result?.success ? result.data : [],
    error: (result && !result.success && result.error) || query.error?.message,
    isLoading: query.isLoading,
  };
}

// The switch flips at once and goes back if the server refuses or fails.
export function useSetEmailTrigger() {
  const queryClient = useQueryClient();
  const queryKey = ["email-triggers"];
  const restore = (previous?: EmailTriggersResult) =>
    previous && queryClient.setQueryData(queryKey, previous);

  return useMutation({
    mutationFn: (input: { key: string; enabled: boolean }) =>
      setEmailTrigger(input.key, input.enabled),
    onMutate: async ({ key, enabled }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<EmailTriggersResult>(queryKey);
      queryClient.setQueryData<EmailTriggersResult>(queryKey, (current) =>
        current?.success
          ? {
              ...current,
              data: current.data.map((t) =>
                t.key === key ? { ...t, enabled } : t,
              ),
            }
          : current,
      );
      return { previous };
    },
    onSuccess: (result, _input, context) => {
      if (!result.success) restore(context?.previous);
    },
    onError: (_error, _input, context) => restore(context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}

/** How many people an audience reaches, refreshed once the admin pauses typing. */
export function useAudienceReach(spec: AudienceSpec) {
  // A string, so the debounce settles; a fresh object each render never would.
  const key = useDebounce(JSON.stringify(spec), 400);
  // A hand-picked list with nobody on it reaches nobody; no need to ask the server.
  const nobodyListed =
    spec.base === "specific_people" && spec.includeEmails.length === 0;
  const query = useQuery({
    queryKey: ["email-reach", key],
    queryFn: () => getAudienceReach(JSON.parse(key)),
    enabled: !nobodyListed,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
  const result = query.data;
  const reach = result?.success ? result.data : null;
  return {
    count: nobodyListed ? 0 : (reach?.count ?? null),
    max: reach?.max ?? null,
    unmatched: nobodyListed ? [] : (reach?.unmatched ?? []),
    error: nobodyListed
      ? undefined
      : (result && !result.success && result.error) || query.error?.message,
    isLoading: query.isLoading,
  };
}

export function useAnnouncements() {
  const query = useQuery({
    queryKey: ANNOUNCEMENTS_KEY,
    queryFn: getAnnouncements,
    refetchInterval: (q) => {
      const result = q.state.data;
      const active =
        result?.success &&
        result.data.some(
          (a) => a.status === "scheduled" || a.status === "sending",
        );
      return active ? POLL_MS : false;
    },
  });
  const result = query.data;
  return {
    announcements: result?.success ? result.data : [],
    error: (result && !result.success && result.error) || query.error?.message,
    isLoading: query.isLoading,
  };
}

/** One stored announcement, for editing a scheduled one. */
export function useAnnouncement(id: string | null) {
  const query = useQuery({
    queryKey: ["email-announcement", id],
    queryFn: () => getAnnouncement(id as string),
    enabled: !!id,
    staleTime: Infinity,
  });
  const result = query.data;
  return {
    announcement: result?.success ? result.data : null,
    error: (result && !result.success && result.error) || query.error?.message,
    isLoading: query.isLoading,
  };
}

/**
 * The real rendered email, refreshed shortly after the admin stops typing.
 * Blocks still being written are left out so they do not fail the preview.
 */
export function useAnnouncementPreview(title: string, blocks: EmailBlock[]) {
  const finished = blocks.filter(
    (block) => emailBlockSchema.safeParse(block).success,
  );
  // A string, so the debounce settles; a fresh object each render never would.
  const content = useDebounce(JSON.stringify({ title, blocks: finished }), 500);
  const query = useQuery({
    queryKey: ["email-preview", content],
    queryFn: () => previewAnnouncement(JSON.parse(content)),
    placeholderData: (previous) => previous,
  });
  const result = query.data;
  return {
    html: result?.success ? result.data.html : null,
    error: (result && !result.success && result.error) || query.error?.message,
    isFetching: query.isFetching,
  };
}

export function useCancelAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelAnnouncement,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS_KEY }),
  });
}
