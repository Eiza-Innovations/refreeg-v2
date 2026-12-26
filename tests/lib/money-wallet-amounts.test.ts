import { withdrawalBreakdown } from "@/lib/money-wallet/amounts";

describe("withdrawalBreakdown", () => {
  it("takes 5% out of the amount withdrawn", () => {
    expect(withdrawalBreakdown(1_000_000)).toEqual({
      feeKobo: 50_000,
      netKobo: 950_000,
    });
  });

  it("never loses a kobo to rounding", () => {
    const { feeKobo, netKobo } = withdrawalBreakdown(10_010);
    expect(feeKobo + netKobo).toBe(10_010);
  });
});
