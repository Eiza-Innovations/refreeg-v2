-- CreateTable
CREATE TABLE "payment_intents" (
    "reference" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_intents_pkey" PRIMARY KEY ("reference")
);

-- CreateTable
CREATE TABLE "unrecorded_payments" (
    "reference" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "email" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unrecorded_payments_pkey" PRIMARY KEY ("reference"),
    CONSTRAINT "unrecorded_payments_provider_check" CHECK ("provider" IN ('paystack', 'flutterwave')),
    CONSTRAINT "unrecorded_payments_reason_check" CHECK ("reason" IN ('amount_mismatch', 'reference_mismatch', 'currency_mismatch', 'missing_cause_id', 'missing_target_id'))
);

