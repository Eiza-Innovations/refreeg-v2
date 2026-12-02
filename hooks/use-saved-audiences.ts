"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteSavedAudience,
  getSavedAudiences,
} from "@/actions/admin/email-audience-actions";

export const SAVED_AUDIENCES_KEY = ["email-saved-audiences"];

export function useSavedAudiences() {
  const query = useQuery({
    queryKey: SAVED_AUDIENCES_KEY,
    queryFn: getSavedAudiences,
  });
  const result = query.data;
  return {
    audiences: result?.success ? result.data : [],
    error: (result && !result.success && result.error) || query.error?.message,
    isLoading: query.isLoading,
  };
}

export function useDeleteSavedAudience() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteSavedAudience,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: SAVED_AUDIENCES_KEY }),
  });
}
