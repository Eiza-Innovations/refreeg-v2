import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { analyticsPeriodSchema } from "@/lib/schemas/campaign-analytics.schema";
import type { AnalyticsPeriod } from "@/types/campaign-analytics-types";

/**
 * Shared shell for admin analytics reports: checks the caller, validates the
 * period (null for reports without one), and turns failures into a stable message.
 */
export async function runReport<T>(
  name: string,
  period: AnalyticsPeriod | null,
  load: () => Promise<T>,
) {
  try {
    await requireAdminOrManager();
    if (period !== null && !analyticsPeriodSchema.safeParse(period).success) {
      return { success: false, error: "Unknown period", data: null };
    }
    return { success: true, error: null, data: await load() };
  } catch (error) {
    console.error(`${name} report failed:`, error);
    return {
      success: false,
      error: "Couldn't load this report. Try again.",
      data: null,
    };
  }
}
