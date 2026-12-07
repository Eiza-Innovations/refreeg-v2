-- AlterTable
ALTER TABLE "public"."kyc_verifications"
ADD COLUMN "admin_notification_claimed_at" TIMESTAMPTZ(6),
ADD COLUMN "didit_resubmission_registered" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "kyc_verifications_document_type_status_updated_at_id_idx"
ON "public"."kyc_verifications"("document_type", "status", "updated_at", "id");

-- CreateIndex
CREATE INDEX "kyc_verifications_user_id_created_at_updated_at_idx"
ON "public"."kyc_verifications"("user_id", "created_at" DESC, "updated_at" DESC);
