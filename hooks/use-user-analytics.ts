"use client";

import { useAnalyticsQuery } from "@/hooks/use-campaign-analytics";
import { getUserAnalytics } from "@/actions/admin/user-analytics-actions";
import type { AnalyticsPeriod } from "@/types/campaign-analytics-types";

export const useUserAnalytics = (period: AnalyticsPeriod) =>
  useAnalyticsQuery(["users", period], () => getUserAnalytics(period));
