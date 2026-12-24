-- Applied after the original web push migration. Do not edit deployed migrations.
ALTER TABLE "web_push_events"
  ADD COLUMN "mobile_status" TEXT,
  ADD COLUMN "mobile_result" JSONB,
  ADD COLUMN "request_hash" TEXT;

ALTER TABLE "web_push_daily_claims" ADD COLUMN "sent_at" TIMESTAMPTZ(6);
UPDATE "web_push_daily_claims" c SET "sent_at" = NOW()
WHERE EXISTS (
  SELECT 1 FROM "web_push_deliveries" d
  WHERE d.notification_id = c.notification_id AND d.status = 'sent'
);

CREATE TABLE "web_push_registration_limits" (
"user_id" UUID NOT NULL PRIMARY KEY
REFERENCES "profiles"("id")
ON DELETE CASCADE ON UPDATE CASCADE,
  "window_start" TIMESTAMPTZ(6) NOT NULL,
  "attempts" INTEGER NOT NULL
);

-- These are server-only tables. Explicit grants to a non-owner Prisma role
-- must be reviewed before deploying; owner/BYPASSRLS roles are unaffected.
ALTER TABLE "web_push_subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "web_push_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "web_push_deliveries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "web_push_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "web_push_daily_claims" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "web_push_registration_limits" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "web_push_subscriptions", "web_push_preferences",
  "web_push_deliveries", "web_push_events", "web_push_daily_claims",
  "web_push_registration_limits" FROM PUBLIC;

DO $$
DECLARE role_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE "web_push_subscriptions", "web_push_preferences", "web_push_deliveries", "web_push_events", "web_push_daily_claims", "web_push_registration_limits" FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
