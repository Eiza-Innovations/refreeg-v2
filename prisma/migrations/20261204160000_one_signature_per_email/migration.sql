-- One signature per email per petition,
-- ignoring case and surrounding spaces.
-- Existing rows are left unchanged.

ALTER TABLE "signatures"
DROP CONSTRAINT IF EXISTS "unique_signature_per_petition_user";

DROP INDEX IF EXISTS "unique_signature_per_petition_user";

DO $$
BEGIN
  EXECUTE format(
    'CREATE UNIQUE INDEX "unique_signature_per_petition_email"
       ON "signatures" ("petition_id", lower(btrim("email")))
       WHERE "created_at" > %L::timestamptz AND "email" NOT LIKE %L',
    now(),
    '%@deleted.refreeg.com'
  );
END $$;