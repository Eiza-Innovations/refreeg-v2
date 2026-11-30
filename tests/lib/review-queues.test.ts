import {
  getReviewStatusBadgeVariant,
  isPendingReviewStatus,
} from "@/lib/admin/review-queues";

describe("review-queues helpers", () => {
  describe("isPendingReviewStatus", () => {
    it("returns true for pending and pending edit", () => {
      expect(isPendingReviewStatus("pending")).toBe(true);
      expect(isPendingReviewStatus("pending edit")).toBe(true);
    });

    it("returns false for non-pending statuses", () => {
      expect(isPendingReviewStatus("approved")).toBe(false);
      expect(isPendingReviewStatus("rejected")).toBe(false);
      expect(isPendingReviewStatus(null)).toBe(false);
      expect(isPendingReviewStatus(undefined)).toBe(false);
    });
  });

  describe("getReviewStatusBadgeVariant", () => {
    it("maps each moderation status to its badge variant", () => {
      expect(getReviewStatusBadgeVariant("approved")).toBe("default");
      expect(getReviewStatusBadgeVariant("pending")).toBe("secondary");
      expect(getReviewStatusBadgeVariant("pending edit")).toBe("outline");
      expect(getReviewStatusBadgeVariant("rejected")).toBe("destructive");
      expect(getReviewStatusBadgeVariant(null)).toBe("destructive");
    });
  });
});
