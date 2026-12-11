/**
 * Wishlist commission cutover: markup → deduction. Dry-run report + idempotent
 * apply.
 *
 * Business change: instead of ADDING a 5% commission to item prices (the
 * retired markup model), RefreeG now DEDUCTS a 5% commission from the amount
 * creators raise through their wishlists. Givers fund the item price; creators
 * receive 95% of what is raised; the commission is disclosed at creation and
 * edit time.
 *
 * Migration policy (non-retroactive — history is never rewritten):
 * - Fully funded items (funded_at set, or contributed >= their effective
 *   target) are left untouched: completed settlements keep their historical
 *   targets, counters and pricing_version.
 * - Retired markup rows (pricing_version 2) that already collected gross >=
 *   price but never crossed the inflated markup target are stamped funded_at,
 *   repriced to the item price and preserved exactly (no further commission).
 * - Every other active item moves to pricing_version 3: funding_target = price,
 *   legacy rows (version 1) keep an exempt baseline L = min(contributed, price)
 *   with budget C = round(L-outstanding * bps); markup rows keep their counters
 *   and gain budget C = collected + round(outstanding * bps), so the remaining
 *   commission is exactly 5% of what is still to be raised.
 * - Archived / removed / soft-deleted wishlists are left untouched; they
 *   migrate on permitted restoration/publication before accepting new gifts.
 * - Pending payment intents quoted under the markup model drain after the
 *   cutover; the allocator recomputes their split against the new model and
 *   flags any variance via settlement_flagged (the giver's total never changes).
 *
 * No schema migration is required: the deduction model reuses the existing
 * commission columns; this script performs the data cutover only.
 *
 * Run:
 *   pnpm tsx scripts/wishlist-commission/migrate-pricing.ts --dry-run
 *   pnpm tsx scripts/wishlist-commission/migrate-pricing.ts --apply --batch <id>
 *
 * Never run --apply against production without a DB backup and a reviewed
 * dry-run report. The script is idempotent (conditional per-row updates) and
 * safe to resume: rows already at pricing_version=3 with a matching batch id
 * are skipped.
 */
import { PrismaClient } from "@prisma/client";
import {
  migrateLegacyItemPricing,
  migrateMarkupItemPricing,
  toKobo,
  koboToDecimalNaira,
  isWishlistCommissionEnabled,
  wishlistCommissionBps,
  LEGACY_PRICING_VERSION,
  MARKUP_PRICING_VERSION,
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
  netAllocated: number;
  commissionCollected: number;
  newCommission: number;
  newTarget: number;
  legacyBaseline: number;
  currentRateBps: number;
  action: "migrate" | "stamp_funded" | "skip";
  reason: string;
  pendingIntents: number;
}

async function loadCandidates() {
  // Active, non-deleted wishlists only. Archived/removed/deleted items stay as-is
  // and migrate later on permitted restore/publication.
  return prisma.wishlist_items.findMany({
    where: {
      wishlist: { deleted_at: null },
      // Skip rows already cut over by this batch policy (idempotent resume).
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
  const pricingVersion = row.pricing_version ?? LEGACY_PRICING_VERSION;
  const collected = toKobo(row.commission_collected);
  const wishlistStatus = row.wishlist?.status ?? "active";
  const deleted = row.wishlist?.deleted_at ?? null;

  const effectiveTarget =
    row.funding_target != null && Number(row.funding_target) > 0
      ? Number(row.funding_target)
      : price;
  const isFullyFunded = Boolean(fundedAt) || contributed >= effectiveTarget;

  let action: DryRunRow["action"] = "skip";
  let reason = "skipped";
  let newCommission = 0;
  let newTarget = price;
  let legacyBaseline = 0;

  if (deleted) {
    reason = "wishlist_deleted";
  } else if (wishlistStatus !== "active") {
    reason = `wishlist_${wishlistStatus}`;
  } else if (isFullyFunded) {
    // Completed settlements and fully funded items are preserved untouched.
    reason = "fully_funded_preserved";
  } else if (!isWishlistCommissionEnabled()) {
    reason = "commission_flag_disabled";
  } else if (pricingVersion >= COMMISSION_PRICING_VERSION) {
    // Already deduction-era (a previous batch cut it over but the batch id
    // differs); keep numbers for the report, nothing to write.
    action = "skip";
    reason = "already_deduction_pricing";
    legacyBaseline = Number(row.legacy_net_baseline ?? 0);
    newCommission = Number(row.commission_amount ?? 0);
    newTarget = effectiveTarget;
  } else if (pricingVersion === MARKUP_PRICING_VERSION) {
    const pricing = migrateMarkupItemPricing({
      priceKobo: toKobo(price),
      contributedKobo: toKobo(contributed),
      currentCommissionAmountKobo: toKobo(row.commission_amount ?? 0),
      commissionCollectedKobo: collected,
      currentRateBps: row.commission_rate_bps ?? wishlistCommissionBps(),
    });
    newCommission = pricing.commissionAmountKobo / 100;
    newTarget = pricing.fundingTargetKobo / 100;
    legacyBaseline = pricing.legacyNetBaselineKobo / 100;
    if (pricing.reachedPrice) {
      // Collected toward the inflated markup target and already covering the
      // item price: stamp funded_at, reprice to the item price, keep counters.
      action = "stamp_funded";
      reason = "reached_price_under_markup";
    } else {
      action = "migrate";
      reason = "markup_to_deduction";
    }
  } else {
    const pricing = migrateLegacyItemPricing({
      priceKobo: toKobo(price),
      contributedKobo: toKobo(contributed),
      fundedAt,
    });
    newCommission = pricing.commissionAmountKobo / 100;
    newTarget = pricing.fundingTargetKobo / 100;
    legacyBaseline = pricing.legacyNetBaselineKobo / 100;
    action = "migrate";
    reason = "legacy_to_deduction";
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
    netAllocated: Number(row.net_allocated ?? 0),
    commissionCollected: collected / 100,
    newCommission,
    newTarget,
    legacyBaseline,
    currentRateBps: row.commission_rate_bps ?? 0,
    action,
    reason,
    pendingIntents: row._count?.contributions ?? 0,
  };
}

async function dryRun() {
  const rows = await loadCandidates();
  const classified = rows.map(classify);
  const toMigrate = classified.filter((r) => r.action === "migrate");
  const toStamp = classified.filter((r) => r.action === "stamp_funded");
  const preserved = classified.filter(
    (r) => r.reason === "fully_funded_preserved",
  );
  const pending = classified.filter(
    (r) => r.pendingIntents > 0 && r.action === "migrate",
  );

  const totals = toMigrate.reduce(
    (acc, r) => {
      acc.items += 1;
      acc.remainingCommission += Math.max(
        r.newCommission - r.commissionCollected,
        0,
      );
      acc.targetDelta += r.newTarget - (r.currentTarget ?? r.price);
      return acc;
    },
    { items: 0, remainingCommission: 0, targetDelta: 0 },
  );

  console.log(
    "=== Wishlist commission cutover (markup -> deduction) DRY RUN ===",
  );
  console.log(
    `commission bps: ${wishlistCommissionBps()} (flag ${isWishlistCommissionEnabled() ? "on" : "off"})`,
  );
  console.log(`candidates scanned: ${classified.length}`);
  console.log(`migrating to deduction pricing: ${toMigrate.length}`);
  console.log(`stamping reached-price markup items funded: ${toStamp.length}`);
  console.log(
    `fully-funded / completed (preserved untouched): ${preserved.length}`,
  );
  console.log(
    `migrating rows with pending intents (drain first): ${pending.length}`,
  );
  console.log(
    `aggregate remaining commission budget on migrated items: NGN ${totals.remainingCommission.toFixed(2)}`,
  );
  console.log(
    `aggregate target change (new T - current target): NGN ${totals.targetDelta.toFixed(2)} (negative = donors asked for less)`,
  );

  console.log("\n--- per-item report (first 50 migrating) ---");
  for (const r of toMigrate.slice(0, 50)) {
    console.log(
      `${r.itemId} | v${r.pricingVersion ?? "?"}->v3 | ${r.name.slice(0, 24).padEnd(24)} | P=${r.price} contributed=${r.contributed} | C=${r.newCommission} (collected ${r.commissionCollected}) T=${r.newTarget} L=${r.legacyBaseline} | pending=${r.pendingIntents}`,
    );
  }
  if (toMigrate.length > 50)
    console.log(`... and ${toMigrate.length - 50} more`);

  console.log("\n--- reached-price markup items to stamp funded ---");
  for (const r of toStamp) {
    console.log(
      `${r.itemId} | P=${r.price} contributed=${r.contributed} | counters preserved (net=${r.netAllocated}, commission=${r.commissionCollected})`,
    );
  }

  console.log("\n--- anomalies requiring review ---");
  for (const r of [...pending, ...toStamp]) {
    console.log(`${r.itemId} | ${r.reason} | pending=${r.pendingIntents}`);
  }

  console.log("\nDry run only. No rows were modified.");
  await prisma.$disconnect();
}

async function apply(batchId: string) {
  if (!batchId) throw new Error("--batch <id> is required for --apply");
  const rows = await loadCandidates();
  const classified = rows.map(classify);
  const toMigrate = classified.filter(
    (r) => r.action === "migrate" || r.action === "stamp_funded",
  );

  let migrated = 0;
  let stamped = 0;
  let skipped = 0;

  for (const r of toMigrate) {
    const isStamp = r.action === "stamp_funded";
    // Conditional, idempotent write: only rows still below the deduction
    // version (or without this batch id) are rewired; concurrent batches and
    // resumed runs never double-write.
    const result = await prisma.wishlist_items.updateMany({
      where: {
        id: r.itemId,
        funded_at: null,
        OR: [
          { pricing_version: null },
          { pricing_version: { lt: COMMISSION_PRICING_VERSION } },
        ],
      },
      data: {
        pricing_version: COMMISSION_PRICING_VERSION,
        // Stamped (reached-price) rows keep their historical rate; migrated
        // rows adopt the current server rate.
        commission_rate_bps: isStamp
          ? r.currentRateBps || wishlistCommissionBps()
          : wishlistCommissionBps(),
        commission_amount: koboToDecimalNaira(r.newCommission * 100),
        funding_target: koboToDecimalNaira(r.newTarget * 100),
        legacy_net_baseline: koboToDecimalNaira(r.legacyBaseline * 100),
        ...(isStamp ? { funded_at: new Date() } : {}),
        commission_applied_at: new Date(),
        commission_migration_batch: batchId,
      },
    });
    if (result.count === 1) {
      if (isStamp) stamped += 1;
      else migrated += 1;
    } else {
      skipped += 1;
    }
  }

  console.log(
    `apply batch=${batchId}: migrated=${migrated}, stamped_funded=${stamped}, skipped=${skipped}`,
  );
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
