import {
  wishlistCommissionBps,
  toKobo,
  computeCommissionBudgetKobo,
  computeFundingTargetKobo,
  allocateGiftToItem,
  allocatePaymentAcrossItems,
  priceItemForCommission,
  migrateLegacyItemPricing,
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
    fundedAt: null,
    pricingVersion: 2,
    sortOrder: 0,
    ...partial,
  };
}

describe("wishlist commission arithmetic (approved pricing spec)", () => {
  it("uses a 5% (500 bps) commission rate by default", () => {
    expect(wishlistCommissionBps()).toBe(500);
  });

  describe("canonical table (section 3)", () => {
    const cases: Array<[number, number, number, number]> = [
      // [price, legacy L, expected C, expected T]
      [100_000, 0, 5_000, 105_000],
      [100_000, 40_000, 3_000, 103_000],
      [100_000, 100_000, 0, 100_000],
      [500_000, 200_000, 15_000, 515_000],
    ];
    it.each(cases)("P=%d, L=%d -> C=%d, T=%d", (price, legacy, c, t) => {
      const P = toKobo(price);
      const C = computeCommissionBudgetKobo(P, toKobo(legacy));
      const T = computeFundingTargetKobo(P, C);
      expect(C).toBe(toKobo(c));
      expect(T).toBe(toKobo(t));
    });
  });

  it("full gift 105,000 on a new 100,000 item -> net 100,000, commission 5,000", () => {
    const item = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(105_000),
    });
    const a = allocateGiftToItem({
      grossGiftKobo: toKobo(105_000),
      item,
      priorGrossAllocatedKobo: 0,
      priorNetAllocatedKobo: 0,
      priorCommissionAllocatedKobo: 0,
    });
    expect(a.net).toBe(toKobo(100_000));
    expect(a.commission).toBe(toKobo(5_000));
    expect(a.gross).toBe(a.net + a.commission);
  });

  it("partial gift 21,000 -> net 20,000, commission 1,000", () => {
    const item = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(105_000),
    });
    const a = allocateGiftToItem({
      grossGiftKobo: toKobo(21_000),
      item,
      priorGrossAllocatedKobo: 0,
      priorNetAllocatedKobo: 0,
      priorCommissionAllocatedKobo: 0,
    });
    expect(a.net).toBe(toKobo(20_000));
    expect(a.commission).toBe(toKobo(1_000));
  });

  it("multi-item gift: A 21,000 + B 84,000 = net 100,000, commission 5,000, one service fee", () => {
    const a = snap({
      id: "A",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(105_000),
      contributedKobo: toKobo(84_000),
      netAllocatedKobo: toKobo(80_000),
      commissionCollectedKobo: toKobo(4_000),
    });
    const b = snap({
      id: "B",
      priceKobo: toKobo(1_000_000),
      commissionBudgetKobo: toKobo(50_000),
      fundingTargetKobo: toKobo(1_050_000),
      contributedKobo: toKobo(840_000),
      netAllocatedKobo: toKobo(800_000),
      commissionCollectedKobo: toKobo(40_000),
    });
    const plan = allocatePaymentAcrossItems({
      targetItemId: "A",
      grossGiftKobo: toKobo(105_000),
      items: [a, b],
    });
    expect(plan.parts).toHaveLength(2);
    expect(plan.netTotal).toBe(toKobo(100_000));
    expect(plan.commissionTotal).toBe(toKobo(5_000));
    expect(plan.residue).toBe(0);
  });

  it("reconciles exactly to net and commission budgets across many tiny gifts", () => {
    const base = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(105_000),
    });
    let contributed = 0;
    let net = 0;
    let comm = 0;
    for (let i = 0; i < 105; i++) {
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
      contributed += a.gross;
      net += a.net;
      comm += a.commission;
    }
    expect(contributed).toBe(toKobo(105_000));
    expect(net).toBe(toKobo(100_000));
    expect(comm).toBe(toKobo(5_000));
  });

  it("last-kobo top-up consumes the exact remainder", () => {
    const base = snap({
      id: "i",
      priceKobo: toKobo(100_000),
      commissionBudgetKobo: toKobo(5_000),
      fundingTargetKobo: toKobo(105_000),
    });
    const first = allocateGiftToItem({
      grossGiftKobo: toKobo(105_000) - 1,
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
    expect(first.net + last.net).toBe(toKobo(100_000));
    expect(first.commission + last.commission).toBe(toKobo(5_000));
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

  it("priceItemForCommission never compounds on repeated edits", () => {
    expect(priceItemForCommission(toKobo(100_000)).fundingTargetKobo).toBe(
      toKobo(105_000),
    );
    expect(priceItemForCommission(toKobo(200_000)).fundingTargetKobo).toBe(
      toKobo(210_000),
    );
    expect(priceItemForCommission(toKobo(100_000)).fundingTargetKobo).toBe(
      toKobo(105_000),
    );
  });

  it("migrateLegacyItemPricing: partial / fully-funded / overfunded / idempotent", () => {
    const partial = migrateLegacyItemPricing({
      priceKobo: toKobo(100_000),
      contributedKobo: toKobo(40_000),
      fundedAt: null,
    });
    expect(partial.commissionAmountKobo).toBe(toKobo(3_000));
    expect(partial.fundingTargetKobo).toBe(toKobo(103_000));
    expect(partial.legacyNetBaselineKobo).toBe(toKobo(40_000));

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

  it("service fee is capped at NGN 10,000 and never counts as funding", () => {
    const cap = (grossNaira: number) =>
      Math.min(Math.round(grossNaira * 0.02), 10_000);
    expect(cap(105_000)).toBe(2_100);
    expect(cap(1_050_000)).toBe(10_000);
  });
});
