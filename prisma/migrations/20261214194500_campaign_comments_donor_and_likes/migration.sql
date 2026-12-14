-- DropForeignKey
ALTER TABLE "comments" DROP CONSTRAINT "comments_cause_id_fkey";
ALTER TABLE "comments" DROP CONSTRAINT "comments_user_id_fkey";

-- AlterTable: allow guest/anonymous donor comments, link to donations, cascade parent replies
ALTER TABLE "comments"
  ALTER COLUMN "user_id" DROP NOT NULL,
  ADD COLUMN "author_name" VARCHAR(120),
  ADD COLUMN "donation_id" UUID;

-- CreateTable: comment_likes for heart/like reactions on campaign comments & replies
CREATE TABLE "comment_likes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "comment_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "comment_likes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uniq_comments_donation_id" ON "comments"("donation_id");
CREATE INDEX "idx_comments_cause_parent_created" ON "comments"("cause_id", "parent_id", "created_at" DESC);
CREATE UNIQUE INDEX "uniq_comment_likes_comment_user" ON "comment_likes"("comment_id", "user_id");
CREATE INDEX "idx_comment_likes_comment_id" ON "comment_likes"("comment_id");
CREATE INDEX "idx_comment_likes_user_id" ON "comment_likes"("user_id");

-- AddForeignKey
ALTER TABLE "comments"
  ADD CONSTRAINT "comments_cause_id_fkey"
  FOREIGN KEY ("cause_id") REFERENCES "causes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "comments"
  ADD CONSTRAINT "comments_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "comments"
  ADD CONSTRAINT "comments_donation_id_fkey"
  FOREIGN KEY ("donation_id") REFERENCES "donations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "comments"
  ADD CONSTRAINT "comments_parent_id_fkey"
  FOREIGN KEY ("parent_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "comment_likes"
  ADD CONSTRAINT "comment_likes_comment_id_fkey"
  FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "comment_likes"
  ADD CONSTRAINT "comment_likes_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
