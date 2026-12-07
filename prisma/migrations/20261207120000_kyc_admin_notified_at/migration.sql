-- Tracks whether admins were emailed about the current KYC review round.
-- Rows already in review are marked as notified so deploying does not
-- re-send a round of emails for every old pending submission.
ALTER TABLE "public"."kyc_verifications"
  ADD COLUMN IF NOT EXISTS "admin_notified_at" TIMESTAMPTZ(6);

UPDATE "public"."kyc_verifications"
  SET "admin_notified_at" = NOW()
  WHERE "admin_notified_at" IS NULL
    AND "status" IN ('pending', 'in_progress', 'resubmitted');
