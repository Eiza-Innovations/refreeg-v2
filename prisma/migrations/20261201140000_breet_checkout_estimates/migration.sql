ALTER TABLE "crypto_payment_intents" ADD COLUMN "expectedCryptoAmount" DECIMAL, ADD COLUMN "quotedRate" DECIMAL, ADD COLUMN "quotedAt" TIMESTAMPTZ(6);
