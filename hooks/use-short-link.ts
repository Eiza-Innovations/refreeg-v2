"use client";

import { useQuery } from "@tanstack/react-query";
import { createShortUrl } from "@/actions/users/url-actions";

/** Petition short link, requested only once `enabled`. */
export function useShortLink(petitionId: string, enabled: boolean) {
  const { data, error, isLoading } = useQuery({
    queryKey: ["short-link", petitionId],
    queryFn: () => createShortUrl(petitionId, "petition"),
    enabled,
    retry: false,
  });

  return {
    shortUrl: data?.success ? data.shortUrl : undefined,
    error: data?.success === false ? data.error : error?.message,
    isLoading,
  };
}
