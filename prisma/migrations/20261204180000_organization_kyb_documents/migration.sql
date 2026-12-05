-- AlterTable
ALTER TABLE "organization_verifications"
ADD COLUMN "status_report_doc_key" TEXT,
ADD COLUMN "memart_doc_key" TEXT,
ADD COLUMN "scuml_doc_key" TEXT,
ADD COLUMN "tin_doc_key" TEXT,
ADD COLUMN "address_proof_doc_key" TEXT;

-- CreateIndex
CREATE INDEX "organization_verifications_status_created_at_idx" ON "organization_verifications"("status", "created_at");

-- Organisations approved before this change get the verified flag.
UPDATE "profiles" SET "is_verified" = true
FROM "organizations"
WHERE "organizations"."owner_id" = "profiles"."id"
  AND "organizations"."verification_status" = 'approved';

-- Unapproved organisation accounts lose the flag earned from individual KYC.
UPDATE "profiles" SET "is_verified" = false
FROM "organizations"
WHERE "organizations"."owner_id" = "profiles"."id"
  AND "profiles"."account_type" = 'organization'
  AND "organizations"."verification_status" <> 'approved'
  AND NOT EXISTS (
    SELECT 1 FROM "organizations" AS "approved"
    WHERE "approved"."owner_id" = "profiles"."id"
      AND "approved"."verification_status" = 'approved'
  );
