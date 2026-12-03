-- Wishlist commission: additive, non-escrow.
-- Adds a 5% commission markup on top of the original item price for wishlist
-- items only. Campaigns, pledges, Breet, tips and referrals are untouched.
-- No custody/wallet/credit balance is introduced; provider split settlement is
-- unchanged in shape (single subaccount + flat transaction_charge), with the
-- commission folded into RefreeG's existing split share.

-- 1. wishlist_items: commission pricing fields (all nullable/defaulted so
--    pre-migration and fully-funded-legacy rows keep their historical values).
ALTER TABLE "wishlist_items" ADD COLUMN "pricing_version" SMALLINT;
ALTER TABLE "wishlist_items" ADD COLUMN "commission_rate_bps" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "wishlist_items" ADD COLUMN "commission_amount" DECIMAL NOT NULL DEFAULT 0;
ALTER TABLE "wishlist_items" ADD COLUMN "funding_target" DECIMAL;
ALTER TABLE "wishlist_items" ADD COLUMN "legacy_net_baseline" DECIMAL NOT NULL DEFAULT 0;
ALTER TABLE "wishlist_items" ADD COLUMN "net_allocated" DECIMAL NOT NULL DEFAULT 0;
ALTER TABLE "wishlist_items" ADD COLUMN "commission_collected" DECIMAL NOT NULL DEFAULT 0;
ALTER TABLE "wishlist_items" ADD COLUMN "commission_applied_at" TIMESTAMPTZ(6);
ALTER TABLE "wishlist_items" ADD COLUMN "commission_migration_batch" VARCHAR(60);

CREATE INDEX "idx_wishlist_items_pricing_version" ON "wishlist_items"("pricing_version");

-- 2. wishlist_contributions: extended as the commission-era payment ledger.
--    The unique paystack_reference + status pending->completed claim flow is
--    unchanged; these columns record the authoritative split for reconciliation.
ALTER TABLE "wishlist_contributions" ADD COLUMN "owner_user_id" UUID;
ALTER TABLE "wishlist_contributions" ADD COLUMN "wishlist_id" UUID;
ALTER TABLE "wishlist_contributions" ADD COLUMN "creator_net" DECIMAL;
ALTER TABLE "wishlist_contributions" ADD COLUMN "commission" DECIMAL;
ALTER TABLE "wishlist_contributions" ADD COLUMN "service_fee" DECIMAL;
ALTER TABLE "wishlist_contributions" ADD COLUMN "quoted_processor_fee" DECIMAL;
ALTER TABLE "wishlist_contributions" ADD COLUMN "actual_processor_fee" DECIMAL;
ALTER TABLE "wishlist_contributions" ADD COLUMN "total_charged" DECIMAL;
ALTER TABLE "wishlist_contributions" ADD COLUMN "pricing_version" SMALLINT;
ALTER TABLE "wishlist_contributions" ADD COLUMN "destination_snapshot" VARCHAR(120);
ALTER TABLE "wishlist_contributions" ADD COLUMN "settlement_flagged" BOOLEAN DEFAULT false;

CREATE INDEX "idx_wishlist_contributions_wishlist_id" ON "wishlist_contributions"("wishlist_id");
CREATE INDEX "idx_wishlist_contributions_owner_user_id" ON "wishlist_contributions"("owner_user_id");

-- 3. wishlist_allocations: immutable per-item allocation ledger for one payment.
CREATE TABLE "wishlist_allocations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contribution_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "gross" DECIMAL NOT NULL,
    "net" DECIMAL NOT NULL,
    "commission" DECIMAL NOT NULL,
    "pricing_version" SMALLINT NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

    CONSTRAINT "wishlist_allocations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "uq_wishlist_allocations_contribution_item" ON "wishlist_allocations"("contribution_id", "item_id");
CREATE INDEX "idx_wishlist_allocations_item_id" ON "wishlist_allocations"("item_id");

ALTER TABLE "wishlist_allocations"
  ADD CONSTRAINT "wishlist_allocations_contribution_id_fkey"
  FOREIGN KEY ("contribution_id") REFERENCES "wishlist_contributions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wishlist_allocations"
  ADD CONSTRAINT "wishlist_allocations_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "wishlist_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. wishlist_allocation_reversals: signed reversal rows linked to originals.
CREATE TABLE "wishlist_allocation_reversals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contribution_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "gross" DECIMAL NOT NULL,
    "net" DECIMAL NOT NULL,
    "commission" DECIMAL NOT NULL,
    "reason" VARCHAR(40) NOT NULL,
    "provider_ref" VARCHAR(120),
    "confirmed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

    CONSTRAINT "wishlist_allocation_reversals_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "idx_wishlist_allocation_reversals_contribution_id" ON "wishlist_allocation_reversals"("contribution_id");
CREATE INDEX "idx_wishlist_allocation_reversals_item_id" ON "wishlist_allocation_reversals"("item_id");

ALTER TABLE "wishlist_allocation_reversals"
  ADD CONSTRAINT "wishlist_allocation_reversals_contribution_id_fkey"
  FOREIGN KEY ("contribution_id") REFERENCES "wishlist_contributions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wishlist_allocation_reversals"
  ADD CONSTRAINT "wishlist_allocation_reversals_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "wishlist_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Invariant guards (defence in depth alongside application checks).
ALTER TABLE "wishlist_allocations"
  ADD CONSTRAINT "wishlist_allocations_net_nonneg" CHECK ("net" >= 0),
  ADD CONSTRAINT "wishlist_allocations_commission_nonneg" CHECK ("commission" >= 0),
  ADD CONSTRAINT "wishlist_allocations_gross_eq_net_plus_commission" CHECK ("gross" = "net" + "commission");

ALTER TABLE "wishlist_items"
  ADD CONSTRAINT "wishlist_items_commission_amount_nonneg" CHECK ("commission_amount" >= 0),
  ADD CONSTRAINT "wishlist_items_net_allocated_nonneg" CHECK ("net_allocated" >= 0),
  ADD CONSTRAINT "wishlist_items_commission_collected_nonneg" CHECK ("commission_collected" >= 0);

-- NOTE: data backfill for pricing_version/commission_amount/funding_target on
-- existing rows is performed by the idempotent apply script
-- scripts/wishlist-commission/apply-migration.ts (dry-run + apply), NOT here,
-- so this migration is safe to apply independently of the pricing cutover.
