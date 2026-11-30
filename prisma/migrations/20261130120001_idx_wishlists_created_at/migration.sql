-- Support wishlist analytics: order/group wishlists by created_at without a seq scan.
-- Single statement: CONCURRENTLY cannot run inside a transaction block.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_wishlists_created_at" ON "public"."wishlists"("created_at");
