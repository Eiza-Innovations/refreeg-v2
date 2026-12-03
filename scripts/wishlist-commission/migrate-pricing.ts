/**
 * Wishlist commission migration: dry-run report + idempotent apply.
 *
 * Policy (approved): 5% markup on the outstanding original price for active,
 * non-deleted, non-fully-funded items. Fully funded items (funded_at or
 * contributed >= price) keep C=0, T=price and pricing_version=1. Overfunded
 * historical anomalies are preserved and flagged, never truncated. Archived /
 * removed / soft-deleted items are left untouched; they migrate on permitted
 * restoration/publication before accepting new gifts.
 *
 * Run:
 *   pnpm tsx scripts/wishlist-commission/migrate-pricing.ts --dry-run
 *   pnpm tsx scripts/wishlist-commission/migrate-pricing.ts --apply --batch <id>
 *
 * Never run --apply against production without a DB backup and a reviewed
 * dry-run report. This script is idempotent (version/conditional update) and
 * safe to resume: rows already at pricing_version=2 with a matching batch id
 * are skipped.
 */
import { PrismaClient } from "@prisma/client";
import {
  migrateLegacyItemPricing,
  toKobo,
  koboToDecimalNaira,
  isWishlistCommissionEnabled,
  wishlistCommissionBps,
  LEGACY_PRICING_VERSION,
  COMMISSION_PRICING_VERSION,
} from "../../lib/wishlist/commission";

const prisma = new PrismaClient();

interface DryRunRow {
  itemId: string;
  wishlistId: string;
  wishlistStatus: string;
  deletedAt: Date | null;
  name: string;
  price: number;
  contributed: number;
  fundedAt: Date | null;
  pricingVersion: number | null;
  currentTarget: number | null;
  currentCommission: number | null;
  newCommission: number;
  newTarget: number;
  legacyBaseline: number;
  eligible: boolean;
  reason: string;
  isFullyFunded: boolean;
  isOverfunded: boolean;
  pendingIntents: number;
}

async function loadCandidates() {
  // Active, non-deleted wishlists only. Archived/removed/deleted items stay as-is
  // and migrate later on permitted restore/publication.
  return prisma.wishlist_items.findMany({
    where: {
      wishlist: { deleted_at: null },
      // Skip rows already migrated by this batch policy (idempotent resume).
      NOT: {
        AND: [
          { pricing_version: COMMISSION_PRICING_VERSION },
          { commission_migration_batch: { not: null } },
        ],
      },
    },
    include: {
      wishlist: { select: { status: true, deleted_at: true } },
      _count: { select: { contributions: { where: { status: "pending" } } } },
    },
    orderBy: { created_at: "asc" },
  });
}

function classify(row: any): DryRunRow {
  const price = Number(row.price);
  const contributed = Number(row.contributed);
  const fundedAt = row.funded_at;
  const pricing = migrateLegacyItemPricing({
    priceKobo: toKobo(price),
    contributedKobo: toKobo(contributed),
    fundedAt,
  });

  const wishlistStatus = row.wishlist?.status ?? "active";
  const deleted = row.wishlist?.deleted_at ?? null;
  const isFullyFunded = pricing.isFullyFunded;
  const isOverfunded = pricing.isOverfunded;

  let eligible = false;
  let reason = "skipped";

  if (deleted) {
    reason = "wishlist_deleted";
  } else if (wishlistStatus !== "active") {
    reason = `wishlist_${wishlistStatus}`;
  } else if (isFullyFunded) {
    reason = "fully_funded_legacy_unchanged";
  } else if (!isWishlistCommissionEnabled()) {
    reason = "commission_flag_disabled";
  } else {
    eligible = true;
    reason = "active_unfunded_or_partial";
  }

  return {
    itemId: row.id,
    wishlistId: row.wishlist_id,
    wishlistStatus,
    deletedAt: deleted,
    name: row.name,
    price,
    contributed,
    fundedAt,
    pricingVersion: row.pricing_version ?? null,
    currentTarget: row.funding_target ? Number(row.funding_target) : null,
    currentCommission: row.commission_amount
      ? Number(row.commission_amount)
      : null,
    newCommission: pricing.commissionAmountKobo / 100,
    newTarget: pricing.fundingTargetKobo / 100,
    legacyBaseline: pricing.legacyNetBaselineKobo / 100,
    eligible,
    reason,
    isFullyFunded,
    isOverfunded,
    pendingIntents: row._count?.contributions ?? 0,
  };
}

async function dryRun() {
  const rows = await loadCandidates();
  const classified = rows.map(classify);
  const eligible = classified.filter((r) => r.eligible);
  const fullyFunded = classified.filter((r) => r.isFullyFunded);
  const overfunded = classified.filter((r) => r.isOverfunded);
  const pending = classified.filter((r) => r.pendingIntents > 0 && r.eligible);

  const totals = eligible.reduce(
    (acc, r) => {
      acc.items += 1;
      acc.commission += r.newCommission;
      acc.targetDelta += r.newTarget - r.price;
      return acc;
    },
    { items: 0, commission: 0, targetDelta: 0 },
  );

  console.log("=== Wishlist commission migration DRY RUN ===");
  console.log(
    `commission bps: ${wishlistCommissionBps()} (flag ${isWishlistCommissionEnabled() ? "on" : "off"})`,
  );
  console.log(`candidates scanned: ${classified.length}`);
  console.log(`eligible to migrate: ${eligible.length}`);
  console.log(`fully-funded legacy (unchanged): ${fullyFunded.length}`);
  console.log(
    `overfunded anomalies (flagged, preserved): ${overfunded.length}`,
  );
  console.log(
    `eligible rows with pending intents (drain first): ${pending.length}`,
  );
  console.log(
    `aggregate new commission budget: NGN ${totals.commission.toFixed(2)}`,
  );
  console.log(
    `aggregate target uplift (T - P): NGN ${totals.targetDelta.toFixed(2)}`,
  );

  console.log("\n--- per-item report (first 50 eligible) ---");
  for (const r of eligible.slice(0, 50)) {
    console.log(
      `${r.itemId} | ${r.name.slice(0, 24).padEnd(24)} | P=${r.price} contributed=${r.contributed} | C=${r.newCommission} T=${r.newTarget} L=${r.legacyBaseline} | pending=${r.pendingIntents}`,
    );
  }
  if (eligible.length > 50) console.log(`... and ${eligible.length - 50} more`);

  console.log("\n--- anomalies requiring review ---");
  for (const r of [...overfunded, ...pending]) {
    console.log(
      `${r.itemId} | ${r.reason} | overfunded=${r.isOverfunded} pending=${r.pendingIntents}`,
    );
  }

  console.log("\nDry run only. No rows were modified.");
  await prisma.$disconnect();
}

async function apply(batchId: string) {
  if (!batchId) throw new Error("--batch <id> is required for --apply");
  const rows = await loadCandidates();
  const classified = rows.map(classify);
  const eligible = classified.filter((r) => r.eligible);

  let updated = 0;
  let skipped = 0;

  for (const r of eligible) {
    // Per-item transactional, idempotent via conditional update: only rows still
    // at legacy/null pricing_version (or without this batch id) get written.
    const result = await prisma.wishlist_items.updateMany({
      where: {
        id: r.itemId,
        // Conditional: don't overwrite a row another batch already migrated.
        OR: [
          { pricing_version: null },
          { pricing_version: LEGACY_PRICING_VERSION },
          { commission_migration_batch: null },
        ],
      },
      data: {
        pricing_version: COMMISSION_PRICING_VERSION,
        commission_rate_bps: wishlistCommissionBps(),
        commission_amount: koboToDecimalNaira(r.newCommission * 100),
        funding_target: koboToDecimalNaira(r.newTarget * 100),
        legacy_net_baseline: koboToDecimalNaira(r.legacyBaseline * 100),
        commission_applied_at: new Date(),
        commission_migration_batch: batchId,
      },
    });
    if (result.count === 1) updated += 1;
    else skipped += 1;
  }

  console.log(`apply batch=${batchId}: updated=${updated}, skipped=${skipped}`);
  await prisma.$disconnect();
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--dry-run")) return dryRun();
  if (args.includes("--apply")) {
    const batchIdx = args.indexOf("--batch");
    const batchId = batchIdx >= 0 ? args[batchIdx + 1] : "";
    return apply(batchId);
  }
  console.error("usage: --dry-run | --apply --batch <id>");
  process.exit(2);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
