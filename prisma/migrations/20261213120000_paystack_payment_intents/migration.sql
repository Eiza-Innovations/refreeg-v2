-- CreateTable
CREATE TABLE "paystack_payment_intents" (
    "reference" VARCHAR NOT NULL,
    "cause_id" UUID,
    "api_campaign_id" UUID,
    "user_id" UUID,
    "amount" DECIMAL NOT NULL,
    "tip_amount" DECIMAL NOT NULL DEFAULT 0,
    "is_international" BOOLEAN NOT NULL DEFAULT false,
    "donor_name" TEXT,
    "donor_email" TEXT NOT NULL,
    "message" TEXT,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "referrer_code" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paystack_payment_intents_pkey" PRIMARY KEY ("reference")
);

-- CreateIndex
CREATE INDEX "paystack_payment_intents_cause_id_idx" ON "paystack_payment_intents"("cause_id");

-- CreateIndex
CREATE INDEX "paystack_payment_intents_api_campaign_id_idx" ON "paystack_payment_intents"("api_campaign_id");

-- CreateIndex
CREATE INDEX "paystack_payment_intents_user_id_idx" ON "paystack_payment_intents"("user_id");

-- AddForeignKey
ALTER TABLE "paystack_payment_intents" ADD CONSTRAINT "paystack_payment_intents_cause_id_fkey" FOREIGN KEY ("cause_id") REFERENCES "causes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paystack_payment_intents" ADD CONSTRAINT "paystack_payment_intents_api_campaign_id_fkey" FOREIGN KEY ("api_campaign_id") REFERENCES "api_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paystack_payment_intents" ADD CONSTRAINT "paystack_payment_intents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- AddCheckConstraint
ALTER TABLE "paystack_payment_intents" ADD CONSTRAINT "paystack_payment_intents_one_target_check" CHECK (num_nonnulls("cause_id", "api_campaign_id") = 1);
