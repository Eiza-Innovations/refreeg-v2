-- Support wishlist analytics: count items funded in a period via funded_at range scans.
-- Single statement: CONCURRENTLY cannot run inside a transaction block.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_wishlist_items_funded_at" ON "public"."wishlist_items"("funded_at");
