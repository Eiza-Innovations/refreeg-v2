-- Support wishlist analytics: bound period scans on the contribution ledger by
-- (status, created_at) so the day/month/year gift queries hit an index.
-- Single statement: CONCURRENTLY cannot run inside a transaction block.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_wishlist_contributions_status_created_at" ON "public"."wishlist_contributions"("status", "created_at");
