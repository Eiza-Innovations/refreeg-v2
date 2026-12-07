-- One signature per email per petition, ignoring case and surrounding spaces.
-- Existing rows are left as they are: the index covers only rows created after
-- this migration runs, so old duplicates cannot make the deploy fail.
-- Anonymised rows share one address per petition or account, so they are excluded.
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
