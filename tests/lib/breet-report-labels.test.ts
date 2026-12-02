import { adminStatus } from "@/lib/payments/breet-report-labels";

describe("adminStatus", () => {
  it("shows a flagged deposit as flagged even if payout looks unconfirmed", () =>
    expect(
      adminStatus({ depositStatus: "flagged", settlementStatus: "not_ready" })
        .label,
    ).toBe("Flagged"));
  it("shows payout state for completed deposits", () =>
    expect(
      adminStatus({ depositStatus: "completed", settlementStatus: "settled" })
        .label,
    ).toBe("Paid"));
});
