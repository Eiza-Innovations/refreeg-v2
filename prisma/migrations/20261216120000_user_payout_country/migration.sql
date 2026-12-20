-- AlterTable
ALTER TABLE "profiles" ADD COLUMN "payout_country" TEXT;

-- AddCheck
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_payout_country_check"
  CHECK ("payout_country" IN ('NG', 'GH', 'KE', 'RW', 'TZ', 'UG'));
