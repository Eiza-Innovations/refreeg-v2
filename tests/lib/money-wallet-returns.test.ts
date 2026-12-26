import { koboToReturn } from "@/lib/money-wallet/returns";

const refund = (amount: number | string, status = "processed") => ({
  amount,
  status,
});

describe("koboToReturn", () => {
  it("takes nothing when there is no refund or dispute", () => {
    expect(koboToReturn(1000, [], [])).toBe(0);
  });

  it("adds partial refunds and never exceeds what was credited", () => {
    expect(
      koboToReturn(1000, [refund("300"), refund(200, "pending")], []),
    ).toBe(500);
    expect(koboToReturn(1000, [refund(1100)], [])).toBe(1000);
  });

  it("ignores a failed refund", () => {
    expect(koboToReturn(1000, [refund(400, "failed")], [])).toBe(0);
  });

  it("holds disputed money until RefreeG wins", () => {
    const open = { status: "awaiting-merchant-feedback" };
    expect(koboToReturn(1000, [], [open])).toBe(1000);
    expect(
      koboToReturn(1000, [], [{ status: "resolved", resolution: "declined" }]),
    ).toBe(0);
  });

  it("counts an accepted dispute and its refund once", () => {
    const lost = {
      status: "resolved",
      resolution: "merchant-accepted",
      refund_amount: 700,
    };
    expect(koboToReturn(1000, [refund(700)], [lost])).toBe(700);
  });
});
