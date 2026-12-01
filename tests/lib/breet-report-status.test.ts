import { settlementStatus } from "@/lib/payments/breet-report-status";
const completed = { status: "completed", settlementFailedAt: null };
describe("settlement reporting", () => {
  it("never assumes receipt means settlement", () =>
    expect(settlementStatus(completed, [])).toBe("unconfirmed"));
  it("recognizes a confirmed payout after an earlier failed attempt", () =>
    expect(
      settlementStatus(completed, [
        { status: "rejected" },
        { status: "completed" },
      ]),
    ).toBe("settled"));
  it("flags multiple payouts", () =>
    expect(
      settlementStatus(completed, [
        { status: "completed" },
        { status: "completed" },
      ]),
    ).toBe("review_required"));
  it("flags a payout still processing alongside a completed one", () =>
    expect(
      settlementStatus(completed, [
        { status: "completed" },
        { status: "processing" },
      ]),
    ).toBe("review_required"));
  it("recognizes reversal", () =>
    expect(settlementStatus(completed, [{ status: "reversed" }])).toBe(
      "failed",
    ));
  it("does not report a pending trade as settled", () =>
    expect(
      settlementStatus({ ...completed, status: "pending" }, [
        { status: "completed" },
      ]),
    ).toBe("not_ready"));
});
