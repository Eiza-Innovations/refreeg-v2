import {
  EIZA_SUPPLY_CAP,
  previewSupplyChange,
} from "@/lib/rewards/eiza-supply-math";

const totals = {
  totalSupply: 100_000_000,
  inCirculation: 61_420_300,
  burnedToDate: 4_200_000,
};

describe("previewSupplyChange", () => {
  it("adds a mint and shows the room left under the cap", () => {
    expect(previewSupplyChange(totals, "mint", 5_000_000)).toEqual({
      totalNow: 100_000_000,
      totalAfter: 105_000_000,
      remainingUnderCap: 145_000_000,
      error: null,
    });
  });

  it("refuses a mint that passes the cap", () => {
    const preview = previewSupplyChange(
      totals,
      "mint",
      EIZA_SUPPLY_CAP - totals.totalSupply + 1,
    );
    expect(preview.error).toBe("Minting this would pass the 250,000,000 cap");
  });

  it("subtracts a burn from the treasury", () => {
    const preview = previewSupplyChange(totals, "burn", 1_200_000);
    expect(preview.totalAfter).toBe(98_800_000);
    expect(preview.remainingUnderCap).toBe(151_200_000);
    expect(preview.error).toBeNull();
  });

  it("refuses to burn coins users hold", () => {
    const preview = previewSupplyChange(totals, "burn", 38_579_701);
    expect(preview.error).toBe(
      "Only 38,579,700 EIZA is in the treasury to burn",
    );
  });
});
