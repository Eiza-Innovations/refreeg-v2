-- CreateEnum
CREATE TYPE "MoneyWalletEntryType" AS ENUM ('donation', 'release', 'withdrawal', 'reversal');

-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('pending', 'success', 'failed');

-- CreateTable
CREATE TABLE "money_wallets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "available_kobo" BIGINT NOT NULL DEFAULT 0,
    "pending_kobo" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "money_wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "money_wallet_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "wallet_id" UUID NOT NULL,
    "type" "MoneyWalletEntryType" NOT NULL,
    "amount_kobo" BIGINT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "released_at" TIMESTAMPTZ(6),

    CONSTRAINT "money_wallet_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "withdrawals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "wallet_id" UUID NOT NULL,
    "amount_kobo" BIGINT NOT NULL,
    "fee_kobo" BIGINT NOT NULL,
    "net_kobo" BIGINT NOT NULL,
    "bank_name" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "withdrawals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "money_wallets_user_id_key" ON "money_wallets"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "money_wallet_entries_key_key" ON "money_wallet_entries"("key");

-- CreateIndex
CREATE INDEX "idx_money_wallet_entries_wallet_created" ON "money_wallet_entries"("wallet_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "withdrawals_reference_key" ON "withdrawals"("reference");

-- CreateIndex
CREATE INDEX "idx_withdrawals_wallet_status_created" ON "withdrawals"("wallet_id", "status", "created_at");

-- AddForeignKey
ALTER TABLE "money_wallets" ADD CONSTRAINT "money_wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "money_wallet_entries" ADD CONSTRAINT "money_wallet_entries_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "money_wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "money_wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Balances can never go negative, whatever the application does.
ALTER TABLE "money_wallets" ADD CONSTRAINT "money_wallets_balances_not_negative" CHECK ("available_kobo" >= 0 AND "pending_kobo" >= 0);
