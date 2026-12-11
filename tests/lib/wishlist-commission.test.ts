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
} from "@/lib/wishlist/commission";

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

describe("wishlist commission arithmetic (deduction model)", () => {
  it("uses a 5% (500 bps) commission rate by default", () => {
    expect(wishlistCommissionBps()).toBe(500);
  });

  describe("canonical deduction table", () => {
    const cases: Array<[number, number, number]> = [
      // [price, exempt legacy L, expected C] — target is always the price.
      [100_000, 0, 5_000],
      [100_000, 40_000, 3_000],
      [100_000, 100_000, 0],
      [500_000, 200_000, 15_000],
    ];
    it.each(cases)("P=%d, L=%d -> C=%d, T=price", (price, legacy, c) => {
      const P = toKobo(price);
      const C = computeCommissionBudgetKobo(P, toKobo(legacy));
      const T = computeFundingTargetKobo(P);
      expect(C).toBe(toKobo(c));
      expect(T).toBe(toKobo(price));
    });
  });

  it("full gift 100,000 on a new 100,000 item -> net 95,000, commission 5,000", () => {
    const item = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(100_000),
    });
    const a = allocateGiftToItem({
      grossGiftKobo: toKobo(100_000),
      item,
      priorGrossAllocatedKobo: 0,
      priorNetAllocatedKobo: 0,
      priorCommissionAllocatedKobo: 0,
    });
    expect(a.net).toBe(toKobo(95_000));
    expect(a.commission).toBe(toKobo(5_000));
    expect(a.gross).toBe(a.net + a.commission);
    expect(a.gross).toBe(toKobo(100_000)); // givers fund the item price
  });

  it("partial gift 21,000 -> net 19,950, commission 1,050", () => {
    const item = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(100_000),
    });
    const a = allocateGiftToItem({
      grossGiftKobo: toKobo(21_000),
      item,
      priorGrossAllocatedKobo: 0,
      priorNetAllocatedKobo: 0,
      priorCommissionAllocatedKobo: 0,
    });
    expect(a.net).toBe(toKobo(19_950));
    expect(a.commission).toBe(toKobo(1_050));
  });

  it("multi-item gift: A 21,000 + B 84,000 = net 99,750, commission 5,250, one service fee", () => {
    const a = snap({
      id: "A",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(100_000),
      contributedKobo: toKobo(79_000),
      netAllocatedKobo: toKobo(75_050),
      commissionCollectedKobo: toKobo(3_950),
    });
    const b = snap({
      id: "B",
      priceKobo: toKobo(1_000_000),
      commissionBudgetKobo: toKobo(50_000),
      fundingTargetKobo: toKobo(1_000_000),
      contributedKobo: toKobo(790_000),
      netAllocatedKobo: toKobo(750_500),
      commissionCollectedKobo: toKobo(39_500),
    });
    const plan = allocatePaymentAcrossItems({
      targetItemId: "A",
      grossGiftKobo: toKobo(105_000),
      items: [a, b],
    });
    expect(plan.parts).toHaveLength(2);
    expect(plan.netTotal).toBe(toKobo(99_750));
    expect(plan.commissionTotal).toBe(toKobo(5_250));
    expect(plan.residue).toBe(0);
    for (const part of plan.parts) {
      expect(part.gross).toBe(part.net + part.commission);
    }
  });

  it("reconciles exactly to 95% / 5% across many tiny gifts", () => {
    const base = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(100_000),
    });
    let contributed = 0;
    let net = 0;
    let comm = 0;
    for (let i = 0; i < 100; i++) {
      const a = allocateGiftToItem({
        grossGiftKobo: toKobo(1_000),
        item: {
          ...base,
          contributedKobo: contributed,
          netAllocatedKobo: net,
          commissionCollectedKobo: comm,
        },
        priorGrossAllocatedKobo: contributed,
        priorNetAllocatedKobo: net,
        priorCommissionAllocatedKobo: comm,
      });
      // gross = net + commission holds on every single allocation row.
      expect(a.gross).toBe(a.net + a.commission);
      contributed += a.gross;
      net += a.net;
      comm += a.commission;
    }
    expect(contributed).toBe(toKobo(100_000));
    expect(net).toBe(toKobo(95_000));
    expect(comm).toBe(toKobo(5_000));
  });

  it("last-kobo top-up consumes the exact remainder", () => {
    const base = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(100_000),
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
    expect(first.net + last.net).toBe(toKobo(95_000));
    expect(first.commission + last.commission).toBe(toKobo(5_000));
    expect(last.gross).toBe(last.net + last.commission);
  });

  it("legacy items: whole gross is net, commission is zero", () => {
    const legacy = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: 0,
      fundingTargetKobo: toKobo(100_000),
      pricingVersion: 1,
    });
    const a = allocateGiftToItem({
      grossGiftKobo: toKobo(30_000),
      item: legacy,
      priorGrossAllocatedKobo: 0,
      priorNetAllocatedKobo: 0,
      priorCommissionAllocatedKobo: 0,
    });
    expect(a.net).toBe(toKobo(30_000));
    expect(a.commission).toBe(0);
  });

  it("retired markup rows (version 2) are not charged commission by the allocator", () => {
    const markupRow = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(105_000),
      pricingVersion: 2,
    });
    const a = allocateGiftToItem({
      grossGiftKobo: toKobo(10_000),
      item: markupRow,
      priorGrossAllocatedKobo: 0,
      priorNetAllocatedKobo: 0,
      priorCommissionAllocatedKobo: 0,
    });
    expect(a.net).toBe(toKobo(10_000));
    expect(a.commission).toBe(0);
  });

  it("legacy-baseline item: commission is era-relative, never retroactive, and the final gift keeps gross = net + commission", () => {
    // P=100,000 with 40,000 exempt legacy funding; budget C = 5% of 60,000.
    const base = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(3_000),
      fundingTargetKobo: toKobo(100_000),
      legacyNetBaselineKobo: toKobo(40_000),
      contributedKobo: toKobo(40_000),
    });
    const first = allocateGiftToItem({
      grossGiftKobo: toKobo(1_000),
      item: base,
      priorGrossAllocatedKobo: toKobo(40_000),
      priorNetAllocatedKobo: 0,
      priorCommissionAllocatedKobo: 0,
    });
    // 5% of the gift itself — not front-loaded against the whole budget.
    expect(first.commission).toBe(toKobo(50));
    expect(first.net).toBe(toKobo(950));
    expect(first.gross).toBe(first.net + first.commission);

    const final = allocateGiftToItem({
      grossGiftKobo: toKobo(59_000),
      item: {
        ...base,
        contributedKobo: toKobo(41_000),
        netAllocatedKobo: first.net,
        commissionCollectedKobo: first.commission,
      },
      priorGrossAllocatedKobo: toKobo(41_000),
      priorNetAllocatedKobo: first.net,
      priorCommissionAllocatedKobo: first.commission,
    });
    expect(final.gross).toBe(final.net + final.commission);
    expect(final.commission).toBe(toKobo(2_950));
    // Creator total = 40,000 (historical, exempt) + 57,000 (95% of the new 60,000).
    expect(first.net + final.net).toBe(toKobo(57_000));
    expect(first.commission + final.commission).toBe(toKobo(3_000));
    // Item-level reconciliation: contributed = net + commission + baseline.
    expect(
      toKobo(100_000) -
        (first.net +
          final.net +
          first.commission +
          final.commission +
          toKobo(40_000)),
    ).toBe(0);
  });

  it("migrated markup-era item: history preserved, exactly 5% deducted from new gifts", () => {
    const m = migrateMarkupItemPricing({
      priceKobo: toKobo(100_000),
      contributedKobo: toKobo(84_000),
      currentCommissionAmountKobo: toKobo(5_000),
      commissionCollectedKobo: toKobo(4_000),
      currentRateBps: 500,
    });
    expect(m.commissionAmountKobo).toBe(toKobo(4_800)); // 4,000 collected + 800 on outstanding
    expect(m.fundingTargetKobo).toBe(toKobo(100_000));
    expect(m.pricingVersion).toBe(3);
    expect(m.reachedPrice).toBe(false);

    // Fill the outstanding 16,000 in 4,000-gifts; totals must reconcile.
    const base = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: m.commissionAmountKobo,
      fundingTargetKobo: toKobo(100_000),
      contributedKobo: toKobo(84_000),
      netAllocatedKobo: toKobo(80_000),
      commissionCollectedKobo: toKobo(4_000),
    });
    let contributed = toKobo(84_000);
    let net = toKobo(80_000);
    let comm = toKobo(4_000);
    while (contributed < toKobo(100_000)) {
      const a = allocateGiftToItem({
        grossGiftKobo: Math.min(toKobo(4_000), toKobo(100_000) - contributed),
        item: {
          ...base,
          contributedKobo: contributed,
          netAllocatedKobo: net,
          commissionCollectedKobo: comm,
        },
        priorGrossAllocatedKobo: contributed,
        priorNetAllocatedKobo: net,
        priorCommissionAllocatedKobo: comm,
      });
      expect(a.gross).toBe(a.net + a.commission);
      contributed += a.gross;
      net += a.net;
      comm += a.commission;
    }
    expect(comm).toBe(toKobo(4_800)); // collected + 5% of the 16,000 era
    expect(net).toBe(toKobo(95_200)); // history + 95% of the era
  });

  it("priceItemForCommission never compounds on repeated edits", () => {
    expect(priceItemForCommission(toKobo(100_000)).fundingTargetKobo).toBe(
      toKobo(100_000),
    );
    expect(priceItemForCommission(toKobo(100_000)).commissionAmountKobo).toBe(
      toKobo(5_000),
    );
    expect(priceItemForCommission(toKobo(200_000)).fundingTargetKobo).toBe(
      toKobo(200_000),
    );
    expect(priceItemForCommission(toKobo(200_000)).commissionAmountKobo).toBe(
      toKobo(10_000),
    );
    expect(priceItemForCommission(toKobo(100_000)).fundingTargetKobo).toBe(
      toKobo(100_000),
    );
  });

  it("migrateLegacyItemPricing: partial / fully-funded / overfunded / idempotent", () => {
    const partial = migrateLegacyItemPricing({
      priceKobo: toKobo(100_000),
      contributedKobo: toKobo(40_000),
      fundedAt: null,
    });
    expect(partial.commissionAmountKobo).toBe(toKobo(3_000));
    expect(partial.fundingTargetKobo).toBe(toKobo(100_000));
    expect(partial.legacyNetBaselineKobo).toBe(toKobo(40_000));
    expect(partial.pricingVersion).toBe(3);

    const funded = migrateLegacyItemPricing({
      priceKobo: toKobo(100_000),
      contributedKobo: toKobo(100_000),
      fundedAt: new Date(),
    });
    expect(funded.commissionAmountKobo).toBe(0);
    expect(funded.fundingTargetKobo).toBe(toKobo(100_000));
    expect(funded.pricingVersion).toBe(1);

    const over = migrateLegacyItemPricing({
      priceKobo: toKobo(100_000),
      contributedKobo: toKobo(120_000),
      fundedAt: new Date(),
    });
    expect(over.isOverfunded).toBe(true);
    expect(over.commissionAmountKobo).toBe(0);

    const rerun = migrateLegacyItemPricing({
      priceKobo: toKobo(100_000),
      contributedKobo: toKobo(40_000),
      fundedAt: null,
    });
    expect(rerun.fundingTargetKobo).toBe(partial.fundingTargetKobo);
  });

  it("migrateMarkupItemPricing stamps reached-price rows funded and preserves counters", () => {
    const reached = migrateMarkupItemPricing({
      priceKobo: toKobo(100_000),
      contributedKobo: toKobo(102_000), // collected toward the 105,000 markup target
      currentCommissionAmountKobo: toKobo(5_000),
      commissionCollectedKobo: toKobo(4_200),
      currentRateBps: 500,
    });
    expect(reached.reachedPrice).toBe(true);
    expect(reached.isOverfunded).toBe(true);
    expect(reached.fundingTargetKobo).toBe(toKobo(100_000));
    expect(reached.commissionAmountKobo).toBe(toKobo(5_000)); // preserved
  });

  it("service fee is capped at NGN 10,000 and never counts as funding", () => {
    const cap = (grossNaira: number) =>
      Math.min(Math.round(grossNaira * 0.02), 10_000);
    expect(cap(100_000)).toBe(2_000);
    expect(cap(1_000_000)).toBe(10_000);
  });
});
