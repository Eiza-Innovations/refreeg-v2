-- CreateEnum
CREATE TYPE "WebPushDeliveryStatus" AS ENUM ('pending', 'sent', 'failed', 'cancelled', 'expired');

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "dedupe_key" TEXT;

-- CreateTable
CREATE TABLE "web_push_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "web_push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "web_push_preferences" (
    "user_id" UUID NOT NULL,
    "new_campaigns" BOOLEAN NOT NULL DEFAULT true,
    "campaign_funding" BOOLEAN NOT NULL DEFAULT true,
    "wishlist_activity" BOOLEAN NOT NULL DEFAULT true,
    "campaign_updates" BOOLEAN NOT NULL DEFAULT true,
    "product_news" BOOLEAN NOT NULL DEFAULT true,
    "quiet_hours" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "web_push_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "web_push_deliveries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "notification_id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "status" "WebPushDeliveryStatus" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_until" TIMESTAMPTZ(6),
    "lease_token" UUID,
    "finished_at" TIMESTAMPTZ(6),
    "last_error" TEXT,

    CONSTRAINT "web_push_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "web_push_events" (
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cursor" UUID,
    "processed_at" TIMESTAMPTZ(6),
    "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "web_push_events_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "web_push_daily_claims" (
    "user_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "notification_id" UUID NOT NULL,

    CONSTRAINT "web_push_daily_claims_pkey" PRIMARY KEY ("user_id","day")
);

-- CreateIndex
CREATE UNIQUE INDEX "web_push_subscriptions_endpoint_key" ON "web_push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "web_push_subscriptions_user_id_idx" ON "web_push_subscriptions"("user_id");

-- CreateIndex
CREATE INDEX "web_push_deliveries_status_next_attempt_at_idx" ON "web_push_deliveries"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "web_push_deliveries_status_finished_at_idx" ON "web_push_deliveries"("status", "finished_at");

-- CreateIndex
CREATE INDEX "web_push_deliveries_subscription_id_idx" ON "web_push_deliveries"("subscription_id");

-- CreateIndex
CREATE UNIQUE INDEX "web_push_deliveries_notification_id_subscription_id_key" ON "web_push_deliveries"("notification_id", "subscription_id");

-- CreateIndex
CREATE INDEX "web_push_events_processed_at_next_attempt_at_idx" ON "web_push_events"("processed_at", "next_attempt_at");

-- CreateIndex
CREATE INDEX "web_push_daily_claims_day_idx" ON "web_push_daily_claims"("day");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_user_id_dedupe_key_key" ON "notifications"("user_id", "dedupe_key");

-- AddForeignKey
ALTER TABLE "web_push_subscriptions" ADD CONSTRAINT "web_push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_push_preferences" ADD CONSTRAINT "web_push_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_push_deliveries" ADD CONSTRAINT "web_push_deliveries_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_push_deliveries" ADD CONSTRAINT "web_push_deliveries_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "web_push_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_push_daily_claims" ADD CONSTRAINT "web_push_daily_claims_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Historical claims only: do not deliver events for pre-deployment milestones.
INSERT INTO "web_push_events" ("key","kind","target_id","payload","processed_at")
SELECT 'campaign:published:' || id,'publication',id,'{}'::jsonb,NOW()
FROM "causes" WHERE status = 'approved' OR COALESCE(raised, 0) > 0;

INSERT INTO "web_push_events" ("key","kind","target_id","payload","processed_at")
SELECT 'campaign:' || c.id || ':milestone:' || m.n,'campaign_milestone',c.id,'{}'::jsonb,NOW()
FROM "causes" c CROSS JOIN (VALUES (25),(50),(75),(100)) m(n)
WHERE c.goal > 0 AND COALESCE(c.raised,0)*100 >= c.goal*m.n;

INSERT INTO "web_push_events" ("key","kind","target_id","payload","processed_at")
SELECT 'wishlist:' || w.id || ':milestone:' || m.n,'wishlist_milestone',w.id,'{}'::jsonb,NOW()
FROM "wishlists" w JOIN (
  SELECT wishlist_id, SUM(COALESCE(NULLIF(funding_target,0),price)) AS target,
    SUM(LEAST(contributed,COALESCE(NULLIF(funding_target,0),price))) AS raised
  FROM "wishlist_items" GROUP BY wishlist_id
) i ON i.wishlist_id=w.id CROSS JOIN (VALUES (25),(50),(75),(100)) m(n)
WHERE i.target > 0 AND i.raised*100 >= i.target*m.n;

INSERT INTO "web_push_events" ("key","kind","target_id","payload","processed_at")
SELECT 'wishlist:item:' || id || ':funded','wishlist_item',wishlist_id,'{}'::jsonb,NOW()
FROM "wishlist_items" WHERE funded_at IS NOT NULL;

INSERT INTO "web_push_events" ("key","kind","target_id","payload","processed_at")
SELECT 'email:follower:' || c.id || ':' || m.n,'legacy_follower_email',c.id,'{}'::jsonb,NOW()
FROM "causes" c CROSS JOIN (VALUES (50),(100)) m(n)
WHERE c.goal > 0 AND COALESCE(c.raised,0)*100 >= c.goal*m.n;
