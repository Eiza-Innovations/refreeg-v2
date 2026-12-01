import { prisma } from "@/lib/prisma";
import { lagosDay } from "@/lib/campaign-analytics/period";

// Per-process memo so a signed-in user costs one insert per day, not one per request.
const recorded = new Set<string>();
let recordedDay = "";

/** Marks the user as seen today (Lagos time) for active-user analytics. Never throws. */
export function recordDailyActivity(userId: string) {
  const day = lagosDay();
  const dayKey = day.toISOString().slice(0, 10);
  if (dayKey !== recordedDay) {
    recorded.clear();
    recordedDay = dayKey;
  }
  const key = `${userId}:${dayKey}`;
  if (recorded.has(key)) return;
  recorded.add(key);

  prisma.user_daily_activity
    .createMany({ data: [{ user_id: userId, day }], skipDuplicates: true })
    .catch((error) => {
      recorded.delete(key);
      console.error("[daily-activity] insert failed:", error);
    });
}
