-- CreateEnum
CREATE TYPE "EizaSupplyAction" AS ENUM ('mint', 'burn');

-- CreateEnum
CREATE TYPE "EizaSupplyStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "EizaSupplyPool" AS ENUM ('rewards_pool', 'unissued_rewards');

-- CreateTable
CREATE TABLE "eiza_supply_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "action" "EizaSupplyAction" NOT NULL,
    "amount" INTEGER NOT NULL,
    "pool" "EizaSupplyPool" NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "EizaSupplyStatus" NOT NULL DEFAULT 'pending',
    "requested_by_id" UUID NOT NULL,
    "approver_id" UUID NOT NULL,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eiza_supply_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_action_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_action_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "eiza_supply_requests_created_at_idx" ON "eiza_supply_requests"("created_at");

-- CreateIndex
CREATE INDEX "eiza_supply_requests_status_action_idx" ON "eiza_supply_requests"("status", "action");

-- CreateIndex
CREATE INDEX "eiza_supply_requests_approver_id_status_idx" ON "eiza_supply_requests"("approver_id", "status");

-- CreateIndex
CREATE INDEX "eiza_supply_requests_requested_by_id_idx" ON "eiza_supply_requests"("requested_by_id");

-- CreateIndex
CREATE INDEX "admin_action_codes_user_id_created_at_idx" ON "admin_action_codes"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "eiza_supply_requests" ADD CONSTRAINT "eiza_supply_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eiza_supply_requests" ADD CONSTRAINT "eiza_supply_requests_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_action_codes" ADD CONSTRAINT "admin_action_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- AddCheck
ALTER TABLE "eiza_supply_requests" ADD CONSTRAINT "eiza_supply_requests_amount_positive" CHECK ("amount" > 0);

-- AddCheck
ALTER TABLE "eiza_supply_requests" ADD CONSTRAINT "eiza_supply_requests_second_approver" CHECK ("requested_by_id" <> "approver_id");
