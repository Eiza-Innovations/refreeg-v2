"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { parseAsBoolean, parseAsStringLiteral, useQueryState } from "nuqs";
import {
  getCampaignDropOff,
  getCampaignOverview,
  getFraudRisk,
  getFundingVelocity,
} from "@/actions/admin/campaign-analytics-actions";
import type { VelocityQuery } from "@/lib/schemas/campaign-analytics.schema";
import type {
  AnalyticsPeriod,
  AnalyticsActionResult,
} from "@/types/campaign-analytics-types";

const ANALYTICS_KEY = "campaign-analytics";
const periods = ["day", "month", "year"] as const;

export function useAnalyticsQuery<T>(
  key: unknown[],
  load: () => Promise<AnalyticsActionResult<T>>,
  enabled = true,
  keepPrevious = false,
) {
  const query = useQuery({
    queryKey: [ANALYTICS_KEY, ...key],
    queryFn: load,
    staleTime: 60_000,
    enabled,
    // Paged tables keep the old page on screen while the next one loads.
    ...(keepPrevious && { placeholderData: keepPreviousData }),
  });
  const error = query.data?.error ?? query.error?.message ?? null;
  return {
    data: query.data?.data ?? null,
    isLoading: query.isPending,
    isPlaceholderData: query.isPlaceholderData,
    error,
    visibleError: query.isPlaceholderData ? null : error,
    refetch: query.refetch,
  };
}

export function useAnalyticsPeriod() {
  const [period, setPeriod] = useQueryState(
    "period",
    parseAsStringLiteral(periods).withDefault("month"),
  );
  const [compare, setCompare] = useQueryState(
    "compare",
    parseAsBoolean.withDefault(false),
  );
  return { period, setPeriod, compare, setCompare };
}

export const useCampaignOverview = (period: AnalyticsPeriod) =>
  useAnalyticsQuery(["overview", period], () => getCampaignOverview(period));

export const useFundingVelocity = (
  period: AnalyticsPeriod,
  query: VelocityQuery,
) =>
  useAnalyticsQuery(
    ["velocity", period, query],
    () => getFundingVelocity(period, query),
    true,
    true,
  );

export const useCampaignDropOff = (period: AnalyticsPeriod) =>
  useAnalyticsQuery(["drop-off", period], () => getCampaignDropOff(period));

export const useFraudRisk = (page = 0) =>
  useAnalyticsQuery(["fraud-risk", page], () => getFraudRisk(page), true, true);

export function useRefreshCampaignAnalytics() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [ANALYTICS_KEY] });
}
