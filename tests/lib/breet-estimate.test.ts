import {
  compareCryptoAmount,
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
  it("computes indicative fees without rounding intermediate amounts", () => {
    const quote = estimateCryptoDonation(100, 1447);
    expect(quote.gross).toBe(144700);
    expect(quote.markup).toBe(7235);
    expect(quote.providerFee).toBe(723.5);
    expect(quote.net).toBe(136741.5);
    expect(() => estimateCryptoDonation(15, 0)).toThrow();
  });
  it("classifies actual received amounts independently of recording", () => {
    expect(compareCryptoAmount(15, 14)).toBe("underpaid");
    expect(compareCryptoAmount(15, 16)).toBe("overpaid");
    expect(compareCryptoAmount(15, 15)).toBe("matched");
    expect(compareCryptoAmount(null, 15)).toBe("unspecified");
  });
});
