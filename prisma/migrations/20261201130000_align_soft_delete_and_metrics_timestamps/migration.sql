-- Preserve the UTC instants stored by Prisma in the old timestamp columns.
BEGIN;

ALTER TABLE "causes"
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(6) USING "deleted_at" AT TIME ZONE 'UTC';

ALTER TABLE "daily_platform_metrics"
  ALTER COLUMN "generated_at" SET DATA TYPE TIMESTAMPTZ(6) USING "generated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(6) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "petitions"
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(6) USING "deleted_at" AT TIME ZONE 'UTC';

ALTER TABLE "wishlists"
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(6) USING "deleted_at" AT TIME ZONE 'UTC';

COMMIT;
