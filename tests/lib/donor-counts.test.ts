/**
 * @jest-environment node
 */
import { countDonorsByCause } from "@/lib/donations/donor-counts";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    donation: { groupBy: jest.fn() },
    crypto_donations: { groupBy: jest.fn() },
  },
}));

describe("countDonorsByCause", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("dedupes signed-in donors across fiat and crypto and adds guest counts", async () => {
    (prisma.donation.groupBy as jest.Mock)
      .mockResolvedValueOnce([
        { causeId: "c1", userId: "u1" },
        { causeId: "c1", userId: "u2" },
      ])
      .mockResolvedValueOnce([{ causeId: "c1", _count: { _all: 2 } }]);

    (prisma.crypto_donations.groupBy as jest.Mock)
      .mockResolvedValueOnce([
        { cause_id: "c1", user_id: "u1" }, // same user as fiat
        { cause_id: "c1", user_id: "u3" },
      ])
      .mockResolvedValueOnce([{ cause_id: "c1", _count: { _all: 1 } }]);

    const result = await countDonorsByCause(["c1", "c2"]);
    expect(result).toEqual({ c1: 6, c2: 0 });
  });
});
