CREATE INDEX "crypto_payment_intents_environment_beneficiaryId_idx" ON "crypto_payment_intents"("environment", "beneficiaryId");

CREATE INDEX "breet_deposits_environment_updatedAt_tradeId_idx" ON "breet_deposits"("environment", "updatedAt" DESC, "tradeId");

CREATE INDEX "breet_deposits_environment_status_updatedAt_idx" ON "breet_deposits"("environment", "status", "updatedAt");

CREATE INDEX "breet_settlements_environment_status_idx" ON "breet_settlements"("environment", "status");

ALTER TABLE "breet_deposits" ADD CONSTRAINT "breet_deposits_intentId_fkey" FOREIGN KEY ("intentId") REFERENCES "crypto_payment_intents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

