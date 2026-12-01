-- Ticket 13/14/15: soft-delete tombstones on petitions, causes and wishlists;
-- remove the cascade on campaign_funnel_events so funnel data survives campaign
-- deletion; make funnel_events.session_id nullable so the retention job can
-- null it; and add the personal-data-free daily_platform_metrics rollup table.

-- ---------------------------------------------------------------------------
-- 1. Soft-delete columns on petitions (Ticket 13)
-- ---------------------------------------------------------------------------
ALTER TABLE "petitions"
  ADD COLUMN "deleted_at"    TIMESTAMP(6),
  ADD COLUMN "deleted_by"    VARCHAR(40),
  ADD COLUMN "deleted_reason" VARCHAR(255);

CREATE INDEX "idx_petitions_deleted_at"
  ON "petitions" ("deleted_at" DESC);

-- ---------------------------------------------------------------------------
-- 2. Soft-delete columns on causes (Ticket 14)
-- ---------------------------------------------------------------------------
ALTER TABLE "causes"
  ADD COLUMN "deleted_at"     TIMESTAMP(6),
  ADD COLUMN "deleted_by"     VARCHAR(40),
  ADD COLUMN "deleted_reason" VARCHAR(255);

CREATE INDEX "idx_causes_deleted_at"
  ON "causes" ("deleted_at" DESC);

-- ---------------------------------------------------------------------------
-- 3. Soft-delete columns on wishlists (Ticket 14)
-- ---------------------------------------------------------------------------
ALTER TABLE "wishlists"
  ADD COLUMN "deleted_at"     TIMESTAMP(6),
  ADD COLUMN "deleted_by"     VARCHAR(40),
  ADD COLUMN "deleted_reason" VARCHAR(255);

CREATE INDEX "idx_wishlists_deleted_at"
  ON "wishlists" ("deleted_at" DESC);

-- ---------------------------------------------------------------------------
-- 4. Stop cascading campaign_funnel_events on cause delete (Ticket 14).
--    Drop the existing FK and recreate it WITHOUT ON DELETE CASCADE so funnel
--    events survive cause soft-deletion. The cause row is now tombstoned
--    (never hard-deleted), so the FK stays valid.
-- ---------------------------------------------------------------------------
ALTER TABLE "campaign_funnel_events"
  DROP CONSTRAINT "campaign_funnel_events_cause_id_fkey";

ALTER TABLE "campaign_funnel_events"
  ADD CONSTRAINT "campaign_funnel_events_cause_id_fkey"
  FOREIGN KEY ("cause_id") REFERENCES "causes"("id")
  ON DELETE NO ACTION;

-- ---------------------------------------------------------------------------
-- 5. Make campaign_funnel_events.session_id nullable (Ticket 15) so the
--    retention job can null it once a row is outside the analytics window.
--    The composite unique (session_id, cause_id, step) still holds; Postgres
--    treats NULLs as distinct in a unique index, so multiple anonymized rows
--    are allowed.
-- ---------------------------------------------------------------------------
ALTER TABLE "campaign_funnel_events"
  ALTER COLUMN "session_id" DROP NOT NULL;

-- ---------------------------------------------------------------------------
-- 6. daily_platform_metrics — daily KPI rollup, NO personal data (Ticket 15).
--    Populated by lib/analytics/daily-metrics-rollup.ts (cron:
--    /api/cron/analytics-retention). Retention: indefinite (aggregate).
-- ---------------------------------------------------------------------------
CREATE TABLE "daily_platform_metrics" (
  "id"                UUID NOT NULL DEFAULT gen_random_uuid(),
  "date"              DATE NOT NULL,
  "created_causes"    INTEGER NOT NULL DEFAULT 0,
  "created_petitions" INTEGER NOT NULL DEFAULT 0,
  "created_wishlists" INTEGER NOT NULL DEFAULT 0,
  "approved_causes"    INTEGER NOT NULL DEFAULT 0,
  "approved_petitions" INTEGER NOT NULL DEFAULT 0,
  "removed_causes"    INTEGER NOT NULL DEFAULT 0,
  "removed_petitions" INTEGER NOT NULL DEFAULT 0,
  "removed_wishlists" INTEGER NOT NULL DEFAULT 0,
  "donation_count"    INTEGER NOT NULL DEFAULT 0,
  "donation_amount"   DECIMAL(18,2) NOT NULL DEFAULT 0,
  "gift_count"        INTEGER NOT NULL DEFAULT 0,
  "gift_amount"       DECIMAL(18,2) NOT NULL DEFAULT 0,
  "fee_amount"        DECIMAL(18,2) NOT NULL DEFAULT 0,
  "signatures"        INTEGER NOT NULL DEFAULT 0,
  "shares"            INTEGER NOT NULL DEFAULT 0,
  "follows"           INTEGER NOT NULL DEFAULT 0,
  "comments"          INTEGER NOT NULL DEFAULT 0,
  "saves"             INTEGER NOT NULL DEFAULT 0,
  "funnel_steps"      JSONB NOT NULL DEFAULT '{}'::jsonb,
  "generated_at"      TIMESTAMP(6) NOT NULL DEFAULT now(),
  "updated_at"        TIMESTAMP(6) NOT NULL DEFAULT now(),
  CONSTRAINT "daily_platform_metrics_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "daily_platform_metrics_date_key"
  ON "daily_platform_metrics" ("date");

CREATE INDEX "idx_daily_platform_metrics_date"
  ON "daily_platform_metrics" ("date" DESC);
