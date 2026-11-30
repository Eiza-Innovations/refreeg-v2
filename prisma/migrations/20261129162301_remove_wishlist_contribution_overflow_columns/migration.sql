/*
  Warnings:

  - You are about to drop the column `parent_reference` on the `wishlist_contributions` table. All the data in the column will be lost.
  - You are about to drop the column `part_index` on the `wishlist_contributions` table. All the data in the column will be lost.
  - You are about to drop the column `wishlist_id` on the `wishlist_contributions` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "wishlist_contributions" DROP CONSTRAINT "wishlist_contributions_wishlist_id_fkey";

-- DropIndex
DROP INDEX "idx_wishlist_contributions_parent_reference";

-- DropIndex
DROP INDEX "idx_wishlist_contributions_wishlist_id";

-- AlterTable
ALTER TABLE "wishlist_contributions" DROP COLUMN "parent_reference",
DROP COLUMN "part_index",
DROP COLUMN "wishlist_id";
