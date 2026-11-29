-- wishlist_contributions.item_id was nullable only to hold unallocated
-- credit rows (item_id NULL, money on the wishlist). Credits are gone, so
-- every contribution now points at a real item. Make the column NOT NULL.
--
-- Prerequisite: confirm there is no credit row left behind before running:
--   select count(*) from wishlist_contributions where item_id is null;
-- must return 0. If it is nonzero, allocate or remove those rows first;
-- do not run this migration until it is zero.

ALTER TABLE "wishlist_contributions" ALTER COLUMN "item_id" SET NOT NULL;
