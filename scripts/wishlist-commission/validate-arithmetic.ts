/**
 * Standalone validation of lib/wishlist/commission.ts against every worked
 * example in the wishlist-commission handoff (section 3). Run with tsx so the
 * pure arithmetic is verified independently of the project test harness.
 */
import {
  wishlistCommissionBps,
  toKobo,
  computeCommissionBudgetKobo,
  computeFundingTargetKobo,
  allocateGiftToItem,
  allocatePaymentAcrossItems,
  priceItemForCommission,
  migrateLegacyItemPricing,
  koboToNaira,
  type ItemPricingSnapshot,
} from "../../lib/wishlist/commission";

let failures = 0;
let checks = 0;

function eq(actual: number, expected: number, label: string) {
  checks++;
  if (actual !== expected) {
    failures++;
    console.error(`✗ ${label}: expected ${expected}, got ${actual}`);
  } else {
    console.log(`✓ ${label}: ${actual}`);
  }
}

function approx(actual: number, expected: number, label: string, tol = 0.01) {
  checks++;
  if (Math.abs(actual - expected) > tol) {
    failures++;
    console.error(`✗ ${label}: expected ~${expected}, got ${actual}`);
  } else {
    console.log(`✓ ${label}: ${actual}`);
  }
}

// The library reads the env at module load; set it before import via process.env.
// (Already imported above; bps getter is called lazily inside functions, so set env now.)
process.env.WISHLIST_COMMISSION_BPS = "500";
process.env.WISHLIST_COMMISSION_ENABLED = "1";

function snap(
  partial: Partial<ItemPricingSnapshot> & { id: string },
): ItemPricingSnapshot {
  return {
    priceKobo: 0,
    commissionBudgetKobo: 0,
    fundingTargetKobo: 0,
    contributedKobo: 0,
    netAllocatedKobo: 0,
    commissionCollectedKobo: 0,
    fundedAt: null,
    pricingVersion: 2,
    sortOrder: 0,
    ...partial,
  };
}

console.log("\n=== Canonical table (section 3) ===");
// | Original price | Legacy funding | Commission budget | New target | Future gross required |
// | 100,000 | 0 | 5,000 | 105,000 | 105,000 |
// | 100,000 | 40,000 | 3,000 | 103,000 | 63,000 |
// | 100,000 | 100,000 | 0 | 100,000 | 0 |
// | 500,000 | 200,000 | 15,000 | 515,000 | 315,000 |
{
  const P = toKobo(100_000);
  eq(
    computeCommissionBudgetKobo(P, toKobo(0)),
    toKobo(5_000),
    "C(P=100k, L=0)",
  );
  eq(
    computeFundingTargetKobo(P, toKobo(5_000)),
    toKobo(105_000),
    "T(P=100k, L=0)",
  );

  eq(
    computeCommissionBudgetKobo(P, toKobo(40_000)),
    toKobo(3_000),
    "C(P=100k, L=40k)",
  );
  eq(
    computeFundingTargetKobo(P, toKobo(3_000)),
    toKobo(103_000),
    "T(P=100k, L=40k)",
  );

  eq(computeCommissionBudgetKobo(P, toKobo(100_000)), 0, "C(P=100k, L=100k)");
  eq(computeFundingTargetKobo(P, 0), toKobo(100_000), "T(P=100k, L=100k)");

  const P2 = toKobo(500_000);
  eq(
    computeCommissionBudgetKobo(P2, toKobo(200_000)),
    toKobo(15_000),
    "C(P=500k, L=200k)",
  );
  eq(
    computeFundingTargetKobo(P2, toKobo(15_000)),
    toKobo(515_000),
    "T(P=500k, L=200k)",
  );
}

console.log("\n=== Worked example: full gift 105,000 on new 100,000 item ===");
// Net 100,000, commission 5,000, service 2,100, giver pays 107,100 + provider fee.
{
  const item = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(105_000),
    contributedKobo: 0,
    netAllocatedKobo: 0,
    commissionCollectedKobo: 0,
    pricingVersion: 2,
  });
  const a = allocateGiftToItem({
    grossGiftKobo: toKobo(105_000),
    item,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  eq(a.net, toKobo(100_000), "full gift net");
  eq(a.commission, toKobo(5_000), "full gift commission");
  eq(a.gross, toKobo(105_000), "full gift gross");
  eq(a.gross, a.net + a.commission, "invariant gross=net+commission");
  // Service fee 2% of 105,000 = 2,100 (capped at 10,000).
  const serviceFee = Math.min(
    Math.round((toKobo(105_000) * 0.02) / 100),
    10_000,
  );
  eq(serviceFee, 2_100, "service fee 2,100");
}

console.log("\n=== Worked example: partial gift 21,000 ===");
// Net 20,000, commission 1,000, service 420.
{
  const item = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(105_000),
    contributedKobo: 0,
    netAllocatedKobo: 0,
    commissionCollectedKobo: 0,
    pricingVersion: 2,
  });
  const a = allocateGiftToItem({
    grossGiftKobo: toKobo(21_000),
    item,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  eq(a.net, toKobo(20_000), "partial 21k net");
  eq(a.commission, toKobo(1_000), "partial 21k commission");
  const serviceFee = Math.min(
    Math.round((toKobo(21_000) * 0.02) / 100),
    10_000,
  );
  eq(serviceFee, 420, "service fee 420");
}

console.log(
  "\n=== Worked example: large gift 1,050,000 service capped at 10,000 ===",
);
{
  const serviceFee = Math.min(
    Math.round((toKobo(1_050_000) * 0.02) / 100),
    10_000,
  );
  eq(serviceFee, 10_000, "service capped at 10,000 (not 21,000)");
  // Net/commission on a 1,050,000 gift against a 1,000,000 price item.
  const item = snap({
    id: "i1",
    priceKobo: toKobo(1_000_000),
    commissionBudgetKobo: toKobo(50_000),
    fundingTargetKobo: toKobo(1_050_000),
    contributedKobo: 0,
    netAllocatedKobo: 0,
    commissionCollectedKobo: 0,
    pricingVersion: 2,
  });
  const a = allocateGiftToItem({
    grossGiftKobo: toKobo(1_050_000),
    item,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  eq(a.net, toKobo(1_000_000), "large gift net");
  eq(a.commission, toKobo(50_000), "large gift commission");
}

console.log("\n=== Multi-item gift (section 7 example A/B) ===");
// A remaining 21,000, B remaining 210,000; gift 105,000.
// A: 21,000 gross (20,000 net + 1,000 commission), B: 84,000 (80,000 net + 4,000 commission).
// One service fee on 105,000 = 2,100.
{
  const a = snap({
    id: "A",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(105_000),
    contributedKobo: toKobo(84_000), // 105,000 - 21,000 remaining
    netAllocatedKobo: toKobo(80_000),
    commissionCollectedKobo: toKobo(4_000),
    pricingVersion: 2,
  });
  const b = snap({
    id: "B",
    priceKobo: toKobo(1_000_000),
    commissionBudgetKobo: toKobo(50_000),
    fundingTargetKobo: toKobo(1_050_000),
    contributedKobo: toKobo(840_000), // 1,050,000 - 210,000 remaining
    netAllocatedKobo: toKobo(800_000),
    commissionCollectedKobo: toKobo(40_000),
    pricingVersion: 2,
  });
  const plan = allocatePaymentAcrossItems({
    targetItemId: "A",
    grossGiftKobo: toKobo(105_000),
    items: [a, b],
  });
  eq(plan.parts.length, 2, "two parts");
  const partA = plan.parts.find((p) => p.itemId === "A")!;
  const partB = plan.parts.find((p) => p.itemId === "B")!;
  eq(partA.gross, toKobo(21_000), "A gross 21,000");
  eq(partA.net, toKobo(20_000), "A net 20,000");
  eq(partA.commission, toKobo(1_000), "A commission 1,000");
  eq(partB.gross, toKobo(84_000), "B gross 84,000");
  eq(partB.net, toKobo(80_000), "B net 80,000");
  eq(partB.commission, toKobo(4_000), "B commission 4,000");
  eq(plan.grossTotal, toKobo(105_000), "sum gross 105,000");
  eq(plan.netTotal, toKobo(100_000), "sum net 100,000");
  eq(plan.commissionTotal, toKobo(5_000), "sum commission 5,000");
  eq(plan.residue, 0, "no residue");
  const serviceFee = Math.min(
    Math.round((plan.grossTotal * 0.02) / 100),
    10_000,
  );
  eq(serviceFee, toKobo(2_100) / 100, "one service fee 2,100");
}

console.log("\n=== Tiny gifts / final kobo / exact remainder ===");
// Many 1,000-ngn (100,000 kobo) gifts on a 100,000 item must reconcile exactly
// to net 100,000 and commission 5,000 at the end.
{
  const item0 = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(105_000),
    contributedKobo: 0,
    netAllocatedKobo: 0,
    commissionCollectedKobo: 0,
    pricingVersion: 2,
  });
  let contributed = 0;
  let netAlloc = 0;
  let commAlloc = 0;
  const gift = toKobo(1_000); // 100,000 kobo
  // 105 gifts of 1,000 exactly fills 105,000.
  for (let i = 0; i < 105; i++) {
    const cur = {
      ...item0,
      contributedKobo: contributed,
      netAllocatedKobo: netAlloc,
      commissionCollectedKobo: commAlloc,
    };
    const a = allocateGiftToItem({
      grossGiftKobo: gift,
      item: cur,
      priorGrossAllocatedKobo: contributed,
      priorNetAllocatedKobo: netAlloc,
      priorCommissionAllocatedKobo: commAlloc,
    });
    contributed += a.gross;
    netAlloc += a.net;
    commAlloc += a.commission;
  }
  eq(contributed, toKobo(105_000), "cumulative gross == target");
  eq(netAlloc, toKobo(100_000), "cumulative net == price");
  eq(commAlloc, toKobo(5_000), "cumulative commission == budget");
}

console.log("\n=== Last-kobo payment: single final top-up ===");
// 104,999 then 1 kobo remainder: must consume exact remainders.
{
  const base = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(105_000),
    contributedKobo: 0,
    netAllocatedKobo: 0,
    commissionCollectedKobo: 0,
    pricingVersion: 2,
  });
  const first = allocateGiftToItem({
    grossGiftKobo: toKobo(105_000) - 1,
    item: base,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  const afterFirst = {
    ...base,
    contributedKobo: first.gross,
    netAllocatedKobo: first.net,
    commissionCollectedKobo: first.commission,
  };
  const last = allocateGiftToItem({
    grossGiftKobo: 1,
    item: afterFirst,
    priorGrossAllocatedKobo: first.gross,
    priorNetAllocatedKobo: first.net,
    priorCommissionAllocatedKobo: first.commission,
  });
  eq(first.gross + last.gross, toKobo(105_000), "sum gross exact");
  eq(first.net + last.net, toKobo(100_000), "sum net exact");
  eq(first.commission + last.commission, toKobo(5_000), "sum commission exact");
}

console.log("\n=== Legacy items: zero commission, whole gross is net ===");
{
  const legacy = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: 0,
    fundingTargetKobo: toKobo(100_000),
    contributedKobo: 0,
    netAllocatedKobo: 0,
    commissionCollectedKobo: 0,
    pricingVersion: 1,
  });
  const a = allocateGiftToItem({
    grossGiftKobo: toKobo(30_000),
    item: legacy,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  eq(a.net, toKobo(30_000), "legacy net == gross");
  eq(a.commission, 0, "legacy commission 0");
}

console.log(
  "\n=== priceItemForCommission: no compounding on repeated edits ===",
);
{
  const p1 = priceItemForCommission(toKobo(100_000));
  eq(p1.fundingTargetKobo, toKobo(105_000), "new 100k target 105k");
  eq(p1.commissionAmountKobo, toKobo(5_000), "new 100k commission 5k");
  // Edit to 200,000 — must be 210,000 regardless of "prior" target (no compounding).
  const p2 = priceItemForCommission(toKobo(200_000));
  eq(p2.fundingTargetKobo, toKobo(210_000), "edit 200k target 210k");
  eq(p2.commissionAmountKobo, toKobo(10_000), "edit 200k commission 10k");
  // Edit back to 100,000 — still 105,000.
  eq(
    priceItemForCommission(toKobo(100_000)).fundingTargetKobo,
    toKobo(105_000),
    "back to 100k -> 105k",
  );
}

console.log("\n=== Migration: partial / fully-funded / restored legacy ===");
{
  // 40,000 legacy funding of 100,000 -> target 103,000, history unchanged.
  const m1 = migrateLegacyItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(40_000),
    fundedAt: null,
  });
  eq(m1.commissionAmountKobo, toKobo(3_000), "migrate partial C=3,000");
  eq(m1.fundingTargetKobo, toKobo(103_000), "migrate partial T=103,000");
  eq(m1.legacyNetBaselineKobo, toKobo(40_000), "migrate L=40,000");

  // Fully funded legacy -> C=0, T=price, version 1.
  const m2 = migrateLegacyItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(100_000),
    fundedAt: new Date(),
  });
  eq(m2.commissionAmountKobo, 0, "migrate fully funded C=0");
  eq(m2.fundingTargetKobo, toKobo(100_000), "migrate fully funded T=price");
  eq(m2.pricingVersion, 1, "migrate fully funded version 1");

  // Overfunded legacy anomaly preserved (not truncated), flagged.
  const m3 = migrateLegacyItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(120_000),
    fundedAt: new Date(),
  });
  eq(m3.isOverfunded ? 1 : 0, 1, "overfunded flagged");
  eq(m3.commissionAmountKobo, 0, "overfunded no commission");

  // Run twice: idempotent — same inputs yield same outputs.
  const m1b = migrateLegacyItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(40_000),
    fundedAt: null,
  });
  eq(m1b.fundingTargetKobo, m1.fundingTargetKobo, "migration idempotent");
}

console.log(
  "\n=== Capacity cap: gift beyond total wishlist room leaves residue ===",
);
{
  const a = snap({
    id: "A",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(105_000),
    contributedKobo: 0,
    netAllocatedKobo: 0,
    commissionCollectedKobo: 0,
    pricingVersion: 2,
  });
  const plan = allocatePaymentAcrossItems({
    targetItemId: "A",
    grossGiftKobo: toKobo(200_000),
    items: [a],
  });
  eq(plan.grossTotal, toKobo(105_000), "capped at target");
  eq(plan.residue, toKobo(95_000), "residue reported");
}

console.log(
  `\n=== RESULT: ${checks - failures}/${checks} passed, ${failures} failed ===`,
);
if (failures > 0) process.exit(1);
