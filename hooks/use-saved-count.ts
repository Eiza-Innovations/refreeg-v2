"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { listBookmarkedIds } from "@/actions/users/saved-actions";
import {
  getSavedCount,
  setSavedCount,
  subscribeSavedCount,
} from "@/lib/saved/saved-count";

/** Saved items badge. Bookmark buttons update the same store afterwards. */
export function useSavedCount(userId: string | undefined): number | null {
  const { data } = useQuery({
    queryKey: ["saved-count", userId],
    queryFn: async () => (await listBookmarkedIds()).length,
    enabled: !!userId,
    // Never replay a cached count over a newer one from a bookmark button.
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!userId) setSavedCount(null);
    else if (data !== undefined) setSavedCount(data);
  }, [userId, data]);

  return useSyncExternalStore(subscribeSavedCount, getSavedCount, () => null);
}
