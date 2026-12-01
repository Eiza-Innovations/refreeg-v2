-- AlterTable
ALTER TABLE "EmailAnnouncement" ADD COLUMN "audience_spec" JSONB;

-- CreateTable
CREATE TABLE "EmailAudienceSegment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "spec" JSONB NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailAudienceSegment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailAudienceSegment_name_key" ON "EmailAudienceSegment"("name");

-- CreateIndex
CREATE INDEX "idx_email_audience_segments_created_at" ON "EmailAudienceSegment"("created_at");
