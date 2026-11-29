-- Overflow gifting (split charges) ledger support.
-- One provider charge may be recorded as several contribution parts, and a
-- residue no item can absorb is held as unallocated credit on the wishlist
-- (item_id NULL, wishlist_id set) until the owner allocates it.
-- Purely additive; existing rows keep parent_reference NULL / part_index 0.

ALTER TABLE "wishlist_contributions"
  ADD COLUMN "wishlist_id" UUID,
  ADD COLUMN "parent_reference" VARCHAR,
  ADD COLUMN "part_index" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "wishlist_contributions" ALTER COLUMN "item_id" DROP NOT NULL;

CREATE UNIQUE INDEX "uq_wishlist_contributions_parent_part"
  ON "wishlist_contributions" ("parent_reference", "part_index")
  WHERE "parent_reference" IS NOT NULL;

CREATE INDEX "idx_wishlist_contributions_wishlist_id"
  ON "wishlist_contributions" ("wishlist_id");

CREATE INDEX "idx_wishlist_contributions_parent_reference"
  ON "wishlist_contributions" ("parent_reference");

ALTER TABLE "wishlist_contributions"
  ADD CONSTRAINT "wishlist_contributions_wishlist_id_fkey"
  FOREIGN KEY ("wishlist_id") REFERENCES "wishlists"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
