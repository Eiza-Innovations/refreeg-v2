-- AlterTable
ALTER TABLE "EmailAnnouncement" ADD COLUMN "blocks" JSONB,
ADD COLUMN "failure_reason" TEXT;

-- AddCheckConstraint
ALTER TABLE "EmailAnnouncement"
  ADD CONSTRAINT "EmailAnnouncement_status_check"
  CHECK ("status" IN ('scheduled', 'sending', 'sent', 'failed', 'cancelled'));

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN "marketing_emails" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "marketing_emails_updated_at" TIMESTAMPTZ(6);
