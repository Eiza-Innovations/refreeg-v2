import { formatNaira } from "@/components/giving/format";

describe("formatNaira", () => {
  it("rounds to whole naira without throwing on minimum fraction digits", () => {
    expect(formatNaira(1234.5)).toBe("₦1,235");
    expect(formatNaira(0)).toBe("₦0");
  });

  it("treats missing or invalid values as zero", () => {
    expect(formatNaira(null)).toBe("₦0");
    expect(formatNaira("abc")).toBe("₦0");
  });
});
