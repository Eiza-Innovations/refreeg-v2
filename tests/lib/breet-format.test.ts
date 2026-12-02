import {
  cleanUsdtInput,
  displayUsdtInput,
  formatUsdt,
} from "@/lib/payments/breet-format";

describe("formatUsdt", () => {
  it("drops trailing zeros", () =>
    expect(formatUsdt("15.500000")).toBe("15.5"));
  it("keeps six decimals", () =>
    expect(formatUsdt(15.768421)).toBe("15.768421"));
  it("shows whole amounts plainly", () => expect(formatUsdt(25)).toBe("25"));
  it("adds thousands separators", () =>
    expect(formatUsdt(60000)).toBe("60,000"));
});

describe("amount input", () => {
  it("shows commas while typing", () => {
    expect(displayUsdtInput("60000")).toBe("60,000");
    expect(displayUsdtInput("1234567.5")).toBe("1,234,567.5");
    expect(displayUsdtInput("60000.")).toBe("60,000.");
  });
  it("cleans pasted text back to a plain number", () => {
    expect(cleanUsdtInput("60,000")).toBe("60000");
    expect(cleanUsdtInput("12.3.4")).toBe("12.34");
    expect(cleanUsdtInput("1.1234567")).toBe("1.123456");
  });
});
