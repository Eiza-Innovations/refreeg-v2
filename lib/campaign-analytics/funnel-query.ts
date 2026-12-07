import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BIG_GIFT_AMOUNT } from "@/lib/campaign-analytics/risk-levels";
import { funnelStepOptions } from "@/lib/options/campaign-analytics.options";
import type { FunnelVisitGroup } from "@/types/campaign-analytics-types";

const steps = funnelStepOptions.map((option) => option.value);

/**
 * Visits in [from, to) counted by what the report splits on, so only a handful
 * of rows leave the database. `depth` is the furthest step reached: some entry
 * points skip a beacon, and counting every earlier step keeps the funnel from
 * widening. Anonymised rows have no session, so each one stands alone.
 */
export function funnelVisitGroups(from: Date, to: Date) {
  return prisma.$queryRaw<FunnelVisitGroup[]>(Prisma.sql`
    WITH visits AS (
      SELECT e.cause_id,
        MAX(array_position(ARRAY[${Prisma.join(steps)}]::text[], e.step)) AS depth,
        (array_agg(e.device ORDER BY e.created_at) FILTER (WHERE e.device IS NOT NULL))[1] AS device,
        COALESCE(bool_or(e.amount > ${BIG_GIFT_AMOUNT}), false) AS big_gift,
        COALESCE(bool_or(e.first_time), false) AS first_time,
        (array_agg(e.reason ORDER BY e.created_at)
          FILTER (WHERE e.step = 'failed' AND e.reason IS NOT NULL))[1] AS reason
      FROM campaign_funnel_events e
      WHERE e.created_at >= ${from} AND e.created_at < ${to}
      GROUP BY e.cause_id, COALESCE(e.session_id, e.id::text)
    )
    SELECT COALESCE(v.depth, 0)::int AS depth, v.device, v.big_gift, v.first_time,
      (c.image IS NULL) AS no_photo,
      CASE WHEN v.depth = ${steps.length}::int THEN NULL ELSE v.reason END AS reason,
      COUNT(*)::int AS visits
    FROM visits v
    JOIN causes c ON c.id = v.cause_id
    GROUP BY 1, 2, 3, 4, 5, 6`);
}
