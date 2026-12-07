import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DonorStats } from "@/types/campaign-analytics-types";

const FAST_RAISE_DAYS = 2;

/** One row per campaign describing who its money came from. */
export function donorStats(causeIds: string[]) {
  return prisma.$queryRaw<DonorStats[]>(Prisma.sql`
    WITH scored AS (
      SELECT c.id, c.user_id, lower(p.email) AS email,
        COALESCE(c.start_date, c.created_at, now())
          + make_interval(days => ${FAST_RAISE_DAYS}::int) AS early_until
      FROM causes c
      JOIN profiles p ON p.id = c.user_id
      WHERE c.id = ANY(${causeIds}::uuid[])
    ), gifts AS (
      SELECT s.id, s.early_until, d.created_at, d.amount,
        COALESCE('user:' || d.user_id::text, 'email:' || lower(d.email)) AS donor,
        COALESCE(d.user_id = s.user_id, false)
          OR COALESCE(lower(d.email) = s.email, false) AS own
      FROM scored s
      JOIN donations d ON d.cause_id = s.id AND d.status = 'completed'
      UNION ALL
      SELECT s.id, s.early_until, x.created_at, x.amount_in_naira,
        COALESCE('user:' || x.user_id::text,
          'wallet:' || COALESCE(x.donor_wallet_address, x.tx_signature)),
        COALESCE(x.user_id = s.user_id, false)
      FROM scored s
      JOIN crypto_donations x ON x.cause_id = s.id AND x.status = 'completed'
    ), per_donor AS (
      SELECT id, SUM(amount) AS total,
        COALESCE(SUM(amount) FILTER (WHERE own), 0) AS own,
        COALESCE(SUM(amount) FILTER (WHERE created_at < early_until), 0) AS early
      FROM gifts
      GROUP BY id, donor
    )
    SELECT id::text AS id, COUNT(*)::int AS donors,
      SUM(total)::float8 AS total, MAX(total)::float8 AS top,
      SUM(own)::float8 AS own, SUM(early)::float8 AS early
    FROM per_donor
    GROUP BY id`);
}
