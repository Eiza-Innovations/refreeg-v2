import type { Kpi, TrendPoint } from "@/types/campaign-analytics-types";

export type UserAnalyticsOverview = {
  totalUsers: number;
  /** Accounts that existed when the period began; base for the growth figure. */
  usersAtPeriodStart: number;
  blockedUsers: number;
  /** Users seen on a day after their sign-up day, last 7 days vs the 7 before. */
  activeUsers: Kpi;
  newUsers: Kpi;
  /** Sign-ups per hour, day or month across the period. */
  series: TrendPoint[];
  cohortLabel: string;
};
