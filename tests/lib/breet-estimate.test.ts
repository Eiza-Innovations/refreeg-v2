import {
  compareCryptoAmount,
  creditedDonationNgn,
  estimateCryptoDonation,
  parseCryptoAmount,
} from "@/lib/payments/breet-estimate";
describe("Breet estimates", () => {
  it("validates the amount without accepting exponent notation", () => {
    expect(parseCryptoAmount("15")).toBe(15);
    expect(parseCryptoAmount("14.99")).toBeNull();
    expect(parseCryptoAmount("1e3")).toBeNull();
    expect(parseCryptoAmount("15.0000001")).toBeNull();
    expect(parseCryptoAmount(null)).toBeNull();
  });
  it("grosses up the donor payment for percentage and flat charges", () => {
    const charges = {
      markupPercent: 5,
      providerPercent: 0.5,
      withdrawalNgn: 50,
    };
    const quote = estimateCryptoDonation(50, 1390, charges);
    expect(quote.total).toBeGreaterThan(50);
    expect(quote.total * 1390 * 0.945 - 50).toBeGreaterThanOrEqual(69500);
    expect(quote.charges).toBeCloseTo(quote.total - 50, 6);
    expect(creditedDonationNgn(quote.total * 1390, 50, quote.total)).toBe(
      69500,
    );
    expect(creditedDonationNgn(69500, null, 50)).toBe(69500);
    expect(creditedDonationNgn((quote.total * 1390) / 2, 50, quote.total)).toBe(
      34750,
    );
    expect(creditedDonationNgn(quote.total * 1390 * 2, 50, quote.total)).toBe(
      139000,
    );
    expect(
      estimateCryptoDonation(50, 1390, {
        markupPercent: 0,
        providerPercent: 0,
        withdrawalNgn: 0,
      }).total,
    ).toBe(50);
    expect(() => estimateCryptoDonation(15, 0, charges)).toThrow();
  });
  it("classifies actual received amounts independently of recording", () => {
    expect(compareCryptoAmount(15, 14)).toBe("underpaid");
    expect(compareCryptoAmount(15, 16)).toBe("overpaid");
    expect(compareCryptoAmount(15, 15)).toBe("matched");
    expect(compareCryptoAmount(null, 15)).toBe("unspecified");
  });
});
