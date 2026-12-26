-- CreateIndex
CREATE INDEX "idx_money_wallets_updated" ON "money_wallets"("updated_at");

-- CreateIndex
CREATE INDEX "idx_withdrawals_status_created" ON "withdrawals"("status", "created_at");

