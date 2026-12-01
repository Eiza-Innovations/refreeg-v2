-- AlterTable
ALTER TABLE "EmailAnnouncement" ADD COLUMN "audience_spec" JSONB;

-- AddCheckConstraint
ALTER TABLE "EmailAnnouncement"
  ADD CONSTRAINT "EmailAnnouncement_audience_check"
  CHECK ("audience" IN (
    'all_users',
    'campaign_owners',
    'campaign_owners_verified',
    'donors',
    'verified_users',
    'organisations',
    'specific_people'
  ));

-- CreateTable
CREATE TABLE "EmailAudienceSegment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "spec" JSONB NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailAudienceSegment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailAudienceSegment_name_key" ON "EmailAudienceSegment"("name");

-- CreateIndex
CREATE INDEX "idx_email_audience_segments_created_at" ON "EmailAudienceSegment"("created_at");

-- CreateIndex
CREATE INDEX "idx_email_audience_segments_created_by" ON "EmailAudienceSegment"("created_by");

-- AddForeignKey
ALTER TABLE "EmailAudienceSegment" ADD CONSTRAINT "EmailAudienceSegment_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
