CREATE TABLE "crypto_payment_intents" (
  "id" UUID NOT NULL,
  "environment" TEXT NOT NULL,
  "causeId" UUID NOT NULL,
  "donorId" UUID,
  "beneficiaryId" UUID NOT NULL,
  "bankId" TEXT NOT NULL,
  "accountLast4" TEXT NOT NULL,
  "accountFingerprint" TEXT NOT NULL,
  "assetId" TEXT NOT NULL,
  "assetIdentifier" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "walletId" TEXT,
  "address" TEXT,
  "status" TEXT NOT NULL DEFAULT 'preparing',
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "crypto_payment_intents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "crypto_payment_intents_environment_label_key" ON "crypto_payment_intents" ("environment", "label");
CREATE UNIQUE INDEX "crypto_payment_intents_environment_address_key" ON "crypto_payment_intents" ("environment", "address");
CREATE UNIQUE INDEX "crypto_payment_intents_environment_walletId_key" ON "crypto_payment_intents" ("environment", "walletId");
CREATE INDEX "crypto_payment_intents_causeId_createdAt_idx" ON "crypto_payment_intents" ("causeId", "createdAt");
CREATE TABLE "breet_deposits" (
  "environment" TEXT NOT NULL,
  "tradeId" TEXT NOT NULL,
  "intentId" UUID,
  "donationId" UUID,
  "status" TEXT NOT NULL,
  "txHash" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "cryptoAmount" DECIMAL NOT NULL,
  "amountUsd" DECIMAL NOT NULL,
  "rate" DECIMAL NOT NULL,
  "feeUsd" DECIMAL,
  "flagFeeUsd" DECIMAL,
  "markupPercent" DECIMAL,
  "markupAmount" DECIMAL,
  "amountSettled" DECIMAL,
  "settlementFailedAt" TIMESTAMPTZ(6),
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "breet_deposits_pkey" PRIMARY KEY ("environment", "tradeId")
);
CREATE INDEX "breet_deposits_intentId_idx" ON "breet_deposits" ("intentId");
CREATE TABLE "breet_settlements" (
  "environment" TEXT NOT NULL,
  "withdrawalId" TEXT NOT NULL,
  "tradeId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "payoutAmount" DECIMAL,
  "fee" DECIMAL,
  "eventTime" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "breet_settlements_pkey" PRIMARY KEY ("environment", "withdrawalId")
);
CREATE INDEX "breet_settlements_environment_tradeId_idx" ON "breet_settlements" ("environment", "tradeId");

CREATE UNIQUE INDEX "breet_deposits_donationId_key" ON "breet_deposits" ("donationId");
CREATE TABLE "breet_webhook_events" (
  "environment" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "receivedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "nextAttemptAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMPTZ(6),
  "lastError" TEXT,
  CONSTRAINT "breet_webhook_events_pkey" PRIMARY KEY ("environment", "eventId")
);
CREATE INDEX "breet_webhook_events_environment_processedAt_nextAttemptAt_idx" ON "breet_webhook_events" ("environment", "processedAt", "nextAttemptAt");
