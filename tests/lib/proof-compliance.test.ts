/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("react", () => ({ cache: (fn: unknown) => fn }));

import { pendingMilestonesFor } from "@/lib/causes/proof-compliance";
import { timeLeftLabel } from "@/lib/duration";
import { proofUpdateSchema } from "@/lib/schemas/proof-update.schema";

const requirement = (cause_id: string, milestone: number, status: string) => ({
  cause_id,
  milestone,
  status,
  deadline: new Date(),
  cause: { title: "School supplies", compliance_paused: false },
});

describe("proof compliance helpers", () => {
  it("keeps only this campaign's pending milestones, in order", () => {
    const requirements = [
      requirement("a", 25, "submitted"),
      requirement("a", 50, "pending"),
      requirement("b", 25, "pending"),
      requirement("a", 75, "pending"),
    ];
    expect(pendingMilestonesFor(requirements, "a")).toEqual([50, 75]);
  });

  it("counts down to a deadline", () => {
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);
    expect(timeLeftLabel(inDays(7))).toBe("7 days left");
    expect(timeLeftLabel(inDays(0.5))).toBe("1 day left");
    expect(timeLeftLabel(inDays(-1))).toBe("due now");
  });

  it("requires a description and at least one file", () => {
    const result = proofUpdateSchema.safeParse({
      milestone: "general",
      description: "too short",
      files: [],
      receiptTitle: "",
      vendor: "",
      receiptDate: "",
      amount: "",
      invoiceNumber: "",
    });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([
      "description",
      "files",
    ]);
  });
});
