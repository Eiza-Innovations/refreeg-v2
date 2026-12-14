/**
 * Standalone validation of lib/wishlist/commission.ts against the deduction
 * model's worked examples. Run with tsx so the pure arithmetic is verified
 * independently of the project test harness:
 *   pnpm tsx scripts/wishlist-commission/validate-arithmetic.ts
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
  migrateMarkupItemPricing,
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

// The library reads the env lazily inside functions, so set it before use.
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
    legacyNetBaselineKobo: 0,
    fundedAt: null,
    pricingVersion: 3,
    sortOrder: 0,
    ...partial,
  };
}

console.log("\n=== Canonical table (deduction model) ===");
// | Item price P | Exempt legacy L | Commission budget C | Funding target T |
// | 100,000      | 0               | 5,000               | 100,000          |
// | 100,000      | 40,000          | 3,000               | 100,000          |
// | 100,000      | 100,000         | 0                   | 100,000          |
// | 500,000      | 200,000         | 15,000              | 500,000          |
{
  const P = toKobo(100_000);
  eq(
    computeCommissionBudgetKobo(P, toKobo(0)),
    toKobo(5_000),
    "C(P=100k, L=0)",
  );
  eq(computeFundingTargetKobo(P), toKobo(100_000), "T = P (L=0)");

  eq(
    computeCommissionBudgetKobo(P, toKobo(40_000)),
    toKobo(3_000),
    "C(P=100k, L=40k)",
  );
  eq(computeFundingTargetKobo(P), toKobo(100_000), "T = P (L=40k)");

  eq(computeCommissionBudgetKobo(P, toKobo(100_000)), 0, "C(P=100k, L=100k)");

  const P2 = toKobo(500_000);
  eq(
    computeCommissionBudgetKobo(P2, toKobo(200_000)),
    toKobo(15_000),
    "C(P=500k, L=200k)",
  );
}

console.log("\n=== Worked example: fully funded new 100,000 item ===");
// Givers fund the item price; creator receives 95%, RefreeG keeps 5%.
{
  const item = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(100_000),
    pricingVersion: 3,
  });
  const a = allocateGiftToItem({
    grossGiftKobo: toKobo(100_000),
    item,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  eq(a.net, toKobo(95_000), "full funding creator net (95%)");
  eq(a.commission, toKobo(5_000), "full funding commission (5%)");
  eq(a.gross, toKobo(100_000), "full funding gross (= item price)");
  eq(a.gross, a.net + a.commission, "invariant gross=net+commission");
  // Service fee 2% of 100,000 = 2,000 (capped at 10,000).
  const serviceFee = Math.min(
    Math.round((toKobo(100_000) * 0.02) / 100),
    10_000,
  );
  eq(serviceFee, 2_000, "service fee 2,000");
}

console.log("\n=== Worked example: partial gift 21,000 ===");
// Net 19,950, commission 1,050, service 420.
{
  const item = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(100_000),
    pricingVersion: 3,
  });
  const a = allocateGiftToItem({
    grossGiftKobo: toKobo(21_000),
    item,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  eq(a.net, toKobo(19_950), "partial 21k net (95%)");
  eq(a.commission, toKobo(1_050), "partial 21k commission (5%)");
  const serviceFee = Math.min(
    Math.round((toKobo(21_000) * 0.02) / 100),
    10_000,
  );
  eq(serviceFee, 420, "service fee 420");
}

console.log("\n=== Worked example: large gift, service fee capped ===");
{
  const serviceFee = Math.min(
    Math.round((toKobo(1_000_000) * 0.02) / 100),
    10_000,
  );
  eq(serviceFee, 10_000, "service capped at 10,000 (not 20,000)");
  const item = snap({
    id: "i1",
    priceKobo: toKobo(1_000_000),
    commissionBudgetKobo: toKobo(50_000),
    fundingTargetKobo: toKobo(1_000_000),
    pricingVersion: 3,
  });
  const a = allocateGiftToItem({
    grossGiftKobo: toKobo(1_000_000),
    item,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  eq(a.net, toKobo(950_000), "large gift net");
  eq(a.commission, toKobo(50_000), "large gift commission");
}

console.log(
  "\n=== Multi-item gift (target A 21k remaining + B 210k remaining) ===",
);
// A: 21,000 gross (19,950 net + 1,050 commission), B: 84,000 (79,800 net + 4,200 commission).
// One service fee on 105,000 = 2,100.
{
  const a = snap({
    id: "A",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(100_000),
    contributedKobo: toKobo(79_000), // 21,000 remaining
    netAllocatedKobo: toKobo(75_050),
    commissionCollectedKobo: toKobo(3_950),
    pricingVersion: 3,
  });
  const b = snap({
    id: "B",
    priceKobo: toKobo(1_000_000),
    commissionBudgetKobo: toKobo(50_000),
    fundingTargetKobo: toKobo(1_000_000),
    contributedKobo: toKobo(790_000), // 210,000 remaining
    netAllocatedKobo: toKobo(750_500),
    commissionCollectedKobo: toKobo(39_500),
    pricingVersion: 3,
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
  eq(partA.net, toKobo(19_950), "A net 19,950");
  eq(partA.commission, toKobo(1_050), "A commission 1,050");
  eq(partB.gross, toKobo(84_000), "B gross 84,000");
  eq(partB.net, toKobo(79_800), "B net 79,800");
  eq(partB.commission, toKobo(4_200), "B commission 4,200");
  eq(plan.grossTotal, toKobo(105_000), "sum gross 105,000");
  eq(plan.netTotal, toKobo(99_750), "sum net 99,750 (95%)");
  eq(plan.commissionTotal, toKobo(5_250), "sum commission 5,250 (5%)");
  eq(plan.residue, 0, "no residue");
  const serviceFee = Math.min(
    Math.round((plan.grossTotal * 0.02) / 100),
    10_000,
  );
  eq(serviceFee, toKobo(2_100) / 100, "one service fee 2,100");
}

console.log("\n=== Tiny gifts reconcile exactly to 95% / 5% ===");
// 100 gifts of 1,000 exactly fill a 100,000 item.
{
  const item0 = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(100_000),
    pricingVersion: 3,
  });
  let contributed = 0;
  let netAlloc = 0;
  let commAlloc = 0;
  const gift = toKobo(1_000);
  for (let i = 0; i < 100; i++) {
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
    if (a.gross !== a.net + a.commission) {
      eq(a.gross, a.net + a.commission, `gift ${i + 1} invariant`);
    }
    contributed += a.gross;
    netAlloc += a.net;
    commAlloc += a.commission;
  }
  eq(contributed, toKobo(100_000), "cumulative gross == target");
  eq(netAlloc, toKobo(95_000), "cumulative net == 95%");
  eq(commAlloc, toKobo(5_000), "cumulative commission == 5%");
}

console.log("\n=== Last-kobo payment: single final top-up ===");
{
  const base = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(100_000),
    pricingVersion: 3,
  });
  const first = allocateGiftToItem({
    grossGiftKobo: toKobo(100_000) - 1,
    item: base,
    priorGrossAllocatedKobo: 0,
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  const last = allocateGiftToItem({
    grossGiftKobo: 1,
    item: {
      ...base,
      contributedKobo: first.gross,
      netAllocatedKobo: first.net,
      commissionCollectedKobo: first.commission,
    },
    priorGrossAllocatedKobo: first.gross,
    priorNetAllocatedKobo: first.net,
    priorCommissionAllocatedKobo: first.commission,
  });
  eq(first.gross + last.gross, toKobo(100_000), "sum gross exact");
  eq(first.net + last.net, toKobo(95_000), "sum net exact");
  eq(first.commission + last.commission, toKobo(5_000), "sum commission exact");
  eq(last.gross, last.net + last.commission, "last kobo invariant");
}

console.log(
  "\n=== Legacy item with exempt baseline: no retroactive deduction ===",
);
// P=100,000, L=40,000 legacy gifts (settled at 100%), C=3,000 on the
// outstanding 60,000. Creator receives 40,000 (history) + 57,000 (95% of new).
{
  const item0 = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(3_000),
    fundingTargetKobo: toKobo(100_000),
    legacyNetBaselineKobo: toKobo(40_000),
    contributedKobo: toKobo(40_000),
    pricingVersion: 3,
  });
  const first = allocateGiftToItem({
    grossGiftKobo: toKobo(1_000),
    item: item0,
    priorGrossAllocatedKobo: toKobo(40_000),
    priorNetAllocatedKobo: 0,
    priorCommissionAllocatedKobo: 0,
  });
  eq(first.commission, toKobo(50), "first new gift commission is 5% of gift");
  eq(first.net, toKobo(950), "first new gift net");
  eq(first.gross, first.net + first.commission, "first gift invariant");
  const final = allocateGiftToItem({
    grossGiftKobo: toKobo(59_000),
    item: {
      ...item0,
      contributedKobo: toKobo(41_000),
      netAllocatedKobo: first.net,
      commissionCollectedKobo: first.commission,
    },
    priorGrossAllocatedKobo: toKobo(41_000),
    priorNetAllocatedKobo: first.net,
    priorCommissionAllocatedKobo: first.commission,
  });
  eq(final.gross, toKobo(59_000), "final legacy-era gift gross");
  eq(final.net, toKobo(56_050), "final legacy-era gift net");
  eq(final.commission, toKobo(2_950), "final legacy-era gift commission");
  eq(final.gross, final.net + final.commission, "final gift invariant");
  // Item-level reconciliation: contributed = net + commission + baseline.
  const totalNet = first.net + final.net;
  const totalComm = first.commission + final.commission;
  eq(totalNet, toKobo(57_000), "era net total (95% of outstanding)");
  eq(totalComm, toKobo(3_000), "era commission total (5% of outstanding)");
  eq(
    toKobo(100_000),
    totalNet + totalComm + toKobo(40_000),
    "contributed == net + commission + legacy baseline",
  );
}

console.log(
  "\n=== Migrated markup-era item: history preserved, 5% on new gifts ===",
);
// P=100,000; markup era collected 84,000 gross (net 80,000, commission 4,000).
// C_total = 4,000 + round(16,000 * 5%) = 4,800; T = 100,000.
{
  const m = migrateMarkupItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(84_000),
    currentCommissionAmountKobo: toKobo(5_000),
    commissionCollectedKobo: toKobo(4_000),
    currentRateBps: 500,
  });
  eq(m.commissionAmountKobo, toKobo(4_800), "markup migration C_total 4,800");
  eq(m.fundingTargetKobo, toKobo(100_000), "markup migration target = price");
  eq(m.pricingVersion, 3, "markup migration version 3");
  eq(m.reachedPrice ? 1 : 0, 0, "markup migration not reached price");

  const item0 = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: m.commissionAmountKobo,
    fundingTargetKobo: toKobo(100_000),
    contributedKobo: toKobo(84_000),
    netAllocatedKobo: toKobo(80_000),
    commissionCollectedKobo: toKobo(4_000),
    pricingVersion: 3,
  });
  let contributed = toKobo(84_000);
  let netAlloc = toKobo(80_000);
  let commAlloc = toKobo(4_000);
  while (contributed < toKobo(100_000)) {
    const a = allocateGiftToItem({
      grossGiftKobo: Math.min(toKobo(4_000), toKobo(100_000) - contributed),
      item: {
        ...item0,
        contributedKobo: contributed,
        netAllocatedKobo: netAlloc,
        commissionCollectedKobo: commAlloc,
      },
      priorGrossAllocatedKobo: contributed,
      priorNetAllocatedKobo: netAlloc,
      priorCommissionAllocatedKobo: commAlloc,
    });
    if (a.gross !== a.net + a.commission) {
      eq(a.gross, a.net + a.commission, "markup-migrated gift invariant");
    }
    contributed += a.gross;
    netAlloc += a.net;
    commAlloc += a.commission;
  }
  eq(contributed, toKobo(100_000), "markup-migrated fills to price");
  eq(commAlloc, toKobo(4_800), "total commission = collected + 5% of era");
  eq(netAlloc, toKobo(95_200), "creator total = era net (95%) + history");
}

console.log(
  "\n=== Migrated markup-era item that already reached the item price ===",
);
{
  const m = migrateMarkupItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(102_000),
    currentCommissionAmountKobo: toKobo(5_000),
    commissionCollectedKobo: toKobo(4_200),
    currentRateBps: 500,
  });
  eq(m.reachedPrice ? 1 : 0, 1, "reached price flagged");
  eq(m.commissionAmountKobo, toKobo(5_000), "budget preserved");
  eq(m.fundingTargetKobo, toKobo(100_000), "target repriced to item price");
  eq(m.isOverfunded ? 1 : 0, 1, "overfunding flagged, preserved");
}

console.log(
  "\n=== priceItemForCommission: no compounding on repeated edits ===",
);
{
  const p1 = priceItemForCommission(toKobo(100_000));
  eq(p1.fundingTargetKobo, toKobo(100_000), "new 100k target = price");
  eq(p1.commissionAmountKobo, toKobo(5_000), "new 100k commission 5k");
  const p2 = priceItemForCommission(toKobo(200_000));
  eq(p2.fundingTargetKobo, toKobo(200_000), "edit 200k target = price");
  eq(p2.commissionAmountKobo, toKobo(10_000), "edit 200k commission 10k");
  eq(
    priceItemForCommission(toKobo(100_000)).fundingTargetKobo,
    toKobo(100_000),
    "back to 100k -> target 100k",
  );
}

console.log(
  "\n=== Migration of legacy (v1) rows: partial / fully-funded / overfunded ===",
);
{
  const m1 = migrateLegacyItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(40_000),
    fundedAt: null,
  });
  eq(m1.commissionAmountKobo, toKobo(3_000), "migrate partial C=3,000");
  eq(m1.fundingTargetKobo, toKobo(100_000), "migrate partial T=price");
  eq(m1.legacyNetBaselineKobo, toKobo(40_000), "migrate L=40,000");
  eq(m1.pricingVersion, 3, "migrate partial version 3");

  const m2 = migrateLegacyItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(100_000),
    fundedAt: new Date(),
  });
  eq(m2.commissionAmountKobo, 0, "migrate fully funded C=0");
  eq(m2.fundingTargetKobo, toKobo(100_000), "migrate fully funded T=price");
  eq(m2.pricingVersion, 1, "migrate fully funded version 1");

  const m3 = migrateLegacyItemPricing({
    priceKobo: toKobo(100_000),
    contributedKobo: toKobo(120_000),
    fundedAt: new Date(),
  });
  eq(m3.isOverfunded ? 1 : 0, 1, "overfunded flagged");
  eq(m3.commissionAmountKobo, 0, "overfunded no commission");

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
    fundingTargetKobo: toKobo(100_000),
    pricingVersion: 3,
  });
  const plan = allocatePaymentAcrossItems({
    targetItemId: "A",
    grossGiftKobo: toKobo(200_000),
    items: [a],
  });
  eq(plan.grossTotal, toKobo(100_000), "capped at target (= price)");
  eq(plan.residue, toKobo(100_000), "residue reported");
}

console.log(
  "\n=== Concurrent/final-gift guard: stale quote cannot breach budgets ===",
);
// Two simultaneous final gifts each quote against the same near-full item; the
// allocator must clamp each to the remaining room and keep the invariant.
{
  const base = snap({
    id: "i1",
    priceKobo: toKobo(100_000),
    commissionBudgetKobo: toKobo(5_000),
    fundingTargetKobo: toKobo(100_000),
    contributedKobo: toKobo(90_000),
    netAllocatedKobo: toKobo(85_500),
    commissionCollectedKobo: toKobo(4_500),
    pricingVersion: 3,
  });
  const first = allocateGiftToItem({
    grossGiftKobo: toKobo(10_000),
    item: base,
    priorGrossAllocatedKobo: toKobo(90_000),
    priorNetAllocatedKobo: toKobo(85_500),
    priorCommissionAllocatedKobo: toKobo(4_500),
  });
  eq(first.gross, toKobo(10_000), "final gift fills remaining room");
  eq(first.net + first.commission, first.gross, "final gift invariant");
  eq(first.net, toKobo(9_500), "final gift net (95%)");
  eq(first.commission, toKobo(500), "final gift commission (5%)");
  const second = allocateGiftToItem({
    grossGiftKobo: toKobo(10_000),
    item: { ...base, fundedAt: new Date() },
    priorGrossAllocatedKobo: toKobo(90_000),
    priorNetAllocatedKobo: toKobo(85_500),
    priorCommissionAllocatedKobo: toKobo(4_500),
  });
  eq(second.gross, 0, "late concurrent gift allocates nothing once funded");
}

console.log(
  `\n=== RESULT: ${checks - failures}/${checks} passed, ${failures} failed ===`,
);
if (failures > 0) process.exit(1);
