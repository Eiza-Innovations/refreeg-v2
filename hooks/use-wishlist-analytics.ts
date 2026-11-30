"use client";

import { useQuery } from "@tanstack/react-query";
import {
  getTopWishlists,
  getWishlistOverview,
} from "@/actions/admin/wishlist-analytics-actions";
import type { AnalyticsPeriod } from "@/types/campaign-analytics-types";

const WISHLIST_ANALYTICS_KEY = "wishlist-analytics";

type ActionResult<T> = { data: T | null; error: string | null };

function useWishlistAnalyticsQuery<T>(
  key: unknown[],
  load: () => Promise<ActionResult<T>>,
) {
  const query = useQuery({
    queryKey: [WISHLIST_ANALYTICS_KEY, ...key],
    queryFn: load,
    staleTime: 60_000,
  });
  return {
    data: query.data?.data ?? null,
    isLoading: query.isPending,
    error: query.data?.error ?? query.error?.message ?? null,
    refetch: query.refetch,
  };
}

export const useWishlistOverview = (period: AnalyticsPeriod) =>
  useWishlistAnalyticsQuery(["overview", period], () =>
    getWishlistOverview(period),
  );

export const useTopWishlists = (period: AnalyticsPeriod) =>
  useWishlistAnalyticsQuery(["top-wishlists", period], () =>
    getTopWishlists(period),
  );
