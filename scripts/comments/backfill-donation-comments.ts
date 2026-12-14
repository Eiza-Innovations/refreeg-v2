/**
 * One-time idempotent backfill: copies existing completed donations with a
 * non-empty `message` into `comments` (linked via `donation_id`).
 *
 * Run:
 *   pnpm tsx scripts/comments/backfill-donation-comments.ts --dry-run
 *   pnpm tsx scripts/comments/backfill-donation-comments.ts --apply
 */
import { PrismaClient } from "@prisma/client";
import { createCommentFromDonation } from "../../lib/comments/donation-comment";

const prisma = new PrismaClient();

async function main() {
  const apply = process.argv.includes("--apply");

  const donations = await prisma.donation.findMany({
    where: {
      status: "completed",
      message: { not: null },
      comment: { is: null },
    },
    select: {
      id: true,
      causeId: true,
      userId: true,
      name: true,
      message: true,
      is_anonymous: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const eligible = donations.filter((d) => Boolean(d.message?.trim()));

  console.log(
    `=== Donation -> Comment Backfill (${apply ? "APPLY" : "DRY RUN"}) ===`,
  );
  console.log(`Eligible completed donations with message: ${eligible.length}`);

  if (!apply) {
    for (const d of eligible.slice(0, 15)) {
      console.log(
        `  ${d.id} | cause=${d.causeId} | anon=${Boolean(d.is_anonymous)} | name=${d.is_anonymous ? "Anonymous" : d.name || "Supporter"} | msg="${d.message?.trim().slice(0, 60)}"`,
      );
    }
    console.log("Dry run only. No rows were inserted.");
    return;
  }

  let inserted = 0;
  let skipped = 0;

  for (const d of eligible) {
    const created = await createCommentFromDonation({
      donationId: d.id,
      causeId: d.causeId,
      userId: d.userId,
      donorName: d.name,
      message: d.message,
      isAnonymous: Boolean(d.is_anonymous),
      createdAt: d.createdAt ?? undefined,
    });
    if (created) inserted += 1;
    else skipped += 1;
  }

  console.log(`Done: inserted=${inserted}, skipped=${skipped}`);
}

main()
  .catch((error) => {
    console.error("Backfill failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
