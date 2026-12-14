jest.mock("@/lib/auth/auth", () => ({ auth: jest.fn() }));
import { auth } from "@/lib/auth/auth";
jest.mock("@/lib/donations/crypto-donations", () => ({
  listCryptoDonationsForCause: () => Promise.resolve([]),
  listCryptoDonationsForUser: () => Promise.resolve([]),
  listCryptoAmounts: () => Promise.resolve([]),
  cryptoRaisedByCause: () => Promise.resolve({}),
  cryptoDonorIds: () => Promise.resolve([]),
  cryptoGivingTotals: () => Promise.resolve({ amount: 0, causeIds: [] }),
  cryptoPlatformTotals: () => Promise.resolve({ amount: 0, causeIds: [] }),
  cryptoGivingSummary: () => Promise.resolve({ count: 0, amount: 0 }),
}));
jest.mock("@/lib/donations/donor-counts", () => ({
  countDonorsByCause: jest.fn().mockResolvedValue({ "cause-1": 1 }),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    donation: {
      aggregate: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
      groupBy: jest.fn(),
    },
    cause_edits: {
      findMany: jest.fn(),
    },
    petitions: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    signatures: {
      count: jest.fn(),
      aggregate: jest.fn(),
      findMany: jest.fn(),
      groupBy: jest.fn(),
    },
    pledges: {
      count: jest.fn(),
    },
    wishlist_contributions: {
      aggregate: jest.fn(),
      count: jest.fn(),
    },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  getPetitionsSignedCount,
  getDashboardStats,
  getUserDonorGivingStats,
  getPlatformWeeklyDeliveredStats,
  getDonationTrends,
  getUserCauses,
  getUserCausesWithStats,
  getUserPetitionsWithStats,
  getCauseAnalytics,
  getPetitionDashboardStats,
  getPetitionSignatureTrends,
  getUserPetitions,
  getPetitionAnalytics,
} from "@/actions/users/dashboard-actions";

const mockPrisma = prisma as unknown as {
  cause: {
    findMany: jest.Mock;
    findUnique: jest.Mock;
    findFirst: jest.Mock;
  };
  donation: {
    aggregate: jest.Mock;
    count: jest.Mock;
    findMany: jest.Mock;
    groupBy: jest.Mock;
  };
  cause_edits: {
    findMany: jest.Mock;
  };
  petitions: {
    findMany: jest.Mock;
    findUnique: jest.Mock;
  };
  signatures: {
    count: jest.Mock;
    aggregate: jest.Mock;
    findMany: jest.Mock;
    groupBy: jest.Mock;
  };
  pledges: {
    count: jest.Mock;
  };
  wishlist_contributions: {
    aggregate: jest.Mock;
    count: jest.Mock;
  };
};

const validUuid = "11111111-1111-1111-1111-111111111111";

describe("dashboard-actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    mockPrisma.cause_edits.findMany.mockResolvedValue([]);
    mockPrisma.donation.count.mockResolvedValue(0);
  });

  describe("getDashboardStats", () => {
    it("returns zero stats when user has no approved causes", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([]);

      const result = await getDashboardStats("user-1");

      expect(result).toEqual({
        totalRaised: 0,
        totalDonors: 0,
        activeCauses: 0,
      });
    });

    it("aggregates donations across approved causes", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([
        { id: "cause-1", status: "approved" },
        { id: "cause-2", status: "pending" },
      ]);
      mockPrisma.donation.groupBy
        .mockResolvedValueOnce([
          { causeId: "cause-1", _sum: { amount: 1500 } },
          { causeId: "cause-2", _sum: { amount: 999 } },
        ])
        .mockResolvedValueOnce([{ userId: "donor-1" }, { userId: "donor-2" }]);

      const result = await getDashboardStats("user-1");

      expect(result.totalDonors).toBe(2);
      expect(result.activeCauses).toBe(1);
      expect(result.totalRaised).toBe(1500);
    });

    it("returns zero stats when prisma throws", async () => {
      mockPrisma.cause.findMany.mockRejectedValue(new Error("db error"));

      const result = await getDashboardStats("user-1");

      expect(result).toEqual({
        totalRaised: 0,
        totalDonors: 0,
        activeCauses: 0,
      });
    });
  });

  describe("getDonationTrends", () => {
    it("returns monthly donation totals", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([
        { id: "cause-1", status: "approved" },
      ]);
      mockPrisma.donation.findMany.mockResolvedValue([
        {
          amount: 100,
          createdAt: new Date("2024-06-15T00:00:00.000Z"),
        },
        {
          amount: 50,
          createdAt: new Date("2024-06-20T00:00:00.000Z"),
        },
      ]);

      const result = await getDonationTrends("user-1");

      expect(result).toHaveLength(1);
      expect(result[0].amount).toBe(150);
      expect(result[0].month).toBeTruthy();
    });

    it("returns an empty array when user has no causes", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([]);

      expect(await getDonationTrends("user-1")).toEqual([]);
    });
  });

  describe("dashboard query count", () => {
    it("loads causes once and never fetches raw donation rows for stats", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([
        { id: "cause-1", status: "approved" },
      ]);
      mockPrisma.donation.groupBy.mockResolvedValue([]);

      await getDashboardStats("user-1");

      expect(mockPrisma.cause.findMany).toHaveBeenCalledTimes(1);
      expect(mockPrisma.donation.aggregate).not.toHaveBeenCalled();
      expect(mockPrisma.donation.findMany).not.toHaveBeenCalled();
    });
  });

  describe("getUserCauses", () => {
    it("filters causes by status when provided", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([{ id: "cause-1" }]);

      const result = await getUserCauses("user-1", "approved");

      expect(result).toHaveLength(1);
      expect(mockPrisma.cause.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "user-1", deleted_at: null, status: "approved" },
          orderBy: { createdAt: "desc" },
        }),
      );
    });
  });

  describe("getUserCausesWithStats", () => {
    it("returns causes with raised totals", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([
        { id: "cause-1", title: "Cause 1" },
      ]);
      mockPrisma.donation.groupBy.mockResolvedValue([
        { causeId: "cause-1", _sum: { amount: 300 }, _count: { _all: 1 } },
      ]);

      const result = await getUserCausesWithStats("user-1");

      expect(result).toEqual([
        expect.objectContaining({ id: "cause-1", raised: 300 }),
      ]);
    });
  });

  describe("getUserPetitionsWithStats", () => {
    it("returns petitions with signature counts", async () => {
      mockPrisma.petitions.findMany.mockResolvedValue([
        { id: "petition-1", title: "Petition 1" },
      ]);
      mockPrisma.signatures.groupBy.mockResolvedValue([
        {
          petition_id: "petition-1",
          _count: { petition_id: 4 },
          _sum: { amount: 40 },
        },
      ]);

      const result = await getUserPetitionsWithStats("user-1");

      expect(result).toEqual([
        expect.objectContaining({ id: "petition-1", signatures: 4 }),
      ]);
    });
  });

  describe("getCauseAnalytics", () => {
    it("returns null for invalid cause ids", async () => {
      expect(await getCauseAnalytics("not-a-uuid")).toBeNull();
      expect(mockPrisma.donation.findMany).not.toHaveBeenCalled();
    });

    it("returns null when caller is unauthenticated or not the cause owner", async () => {
      (auth as jest.Mock).mockResolvedValueOnce(null);
      expect(await getCauseAnalytics(validUuid)).toBeNull();
      expect(mockPrisma.cause.findFirst).not.toHaveBeenCalled();

      mockPrisma.cause.findFirst.mockResolvedValueOnce({
        userId: "other-user",
      });
      expect(await getCauseAnalytics(validUuid)).toBeNull();
      expect(mockPrisma.donation.findMany).not.toHaveBeenCalled();
    });

    it("returns analytics for a valid cause", async () => {
      mockPrisma.donation.aggregate.mockResolvedValue({
        _sum: { amount: 100 },
      });
      mockPrisma.donation.groupBy.mockResolvedValueOnce([
        { userId: "donor-1" },
      ]);
      mockPrisma.donation.findMany
        .mockResolvedValueOnce([{ amount: 100, createdAt: new Date() }])
        .mockResolvedValueOnce([
          {
            message: "Great cause",
            createdAt: new Date(),
            userId: "donor-1",
            is_anonymous: false,
          },
        ]);
      mockPrisma.donation.count
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(1);
      mockPrisma.cause.findFirst
        .mockResolvedValueOnce({ userId: "user-1" })
        .mockResolvedValueOnce({
          goal: 1000,
          shared: 10,
          createdAt: new Date("2024-01-01T00:00:00.000Z"),
        });

      const result = await getCauseAnalytics(validUuid);

      expect(result).toEqual(
        expect.objectContaining({
          overview: expect.objectContaining({
            totalDonations: 100,
            totalDonors: 1,
          }),
          engagement: expect.objectContaining({ shares: 10 }),
        }),
      );
    });

    it("returns null when cause is not found", async () => {
      mockPrisma.donation.findMany.mockResolvedValue([]);
      mockPrisma.cause.findFirst.mockResolvedValue(null);

      expect(await getCauseAnalytics(validUuid)).toBeNull();
    });
  });

  describe("getPetitionDashboardStats", () => {
    it("returns zero stats when user has no approved petitions", async () => {
      mockPrisma.petitions.findMany.mockResolvedValue([]);

      const result = await getPetitionDashboardStats("user-1");

      expect(result).toEqual({
        totalRaised: 0,
        totalDonors: 0,
        activePetitions: 0,
      });
    });

    it("aggregates signature totals for approved petitions", async () => {
      mockPrisma.petitions.findMany.mockResolvedValue([
        { id: "petition-1", status: "approved" },
        { id: "petition-2", status: "rejected" },
      ]);
      mockPrisma.signatures.groupBy
        .mockResolvedValueOnce([
          {
            petition_id: "petition-1",
            _count: { petition_id: 2 },
            _sum: { amount: 2000 },
          },
          {
            petition_id: "petition-2",
            _count: { petition_id: 1 },
            _sum: { amount: 500 },
          },
        ])
        .mockResolvedValueOnce([
          { user_id: "signer-1" },
          { user_id: "signer-2" },
        ]);

      const result = await getPetitionDashboardStats("user-1");

      expect(result.totalDonors).toBe(2);
      expect(result.activePetitions).toBe(1);
      expect(result.totalRaised).toBe(2000);
    });
  });

  describe("getPetitionSignatureTrends", () => {
    it("returns monthly signature totals", async () => {
      mockPrisma.signatures.findMany.mockResolvedValue([
        {
          amount: 25,
          created_at: new Date("2024-05-10T00:00:00.000Z"),
        },
      ]);

      const result = await getPetitionSignatureTrends("user-1");

      expect(result).toHaveLength(1);
      expect(result[0].amount).toBe(25);
    });
  });

  describe("getUserPetitions", () => {
    it("filters petitions by status when provided", async () => {
      mockPrisma.petitions.findMany.mockResolvedValue([{ id: "petition-1" }]);

      const result = await getUserPetitions("user-1", "approved");

      expect(result).toHaveLength(1);
      expect(mockPrisma.petitions.findMany).toHaveBeenCalledWith({
        where: { user_id: "user-1", status: "approved" },
        orderBy: { created_at: "desc" },
      });
    });
  });

  describe("getPetitionAnalytics", () => {
    it("returns null for invalid petition ids", async () => {
      expect(await getPetitionAnalytics("bad-id")).toBeNull();
    });

    it("returns analytics for a valid petition", async () => {
      mockPrisma.signatures.findMany.mockResolvedValue([
        {
          amount: 50,
          created_at: new Date(),
          message: "I support this",
          user_id: "signer-1",
        },
      ]);
      mockPrisma.petitions.findUnique.mockResolvedValue({
        goal: 500,
        shared: 3,
        created_at: new Date("2024-01-01T00:00:00.000Z"),
      });

      const result = await getPetitionAnalytics(validUuid);

      expect(result).toEqual(
        expect.objectContaining({
          overview: expect.objectContaining({
            totalSignatures: 50,
            totalSigners: 1,
          }),
        }),
      );
    });
  });

  describe("getUserDonorGivingStats", () => {
    it("returns zero stats when user has no donations, pledges or wishlist gifts", async () => {
      mockPrisma.donation.aggregate.mockResolvedValue({
        _sum: { amount: null },
      });
      mockPrisma.donation.findMany.mockResolvedValue([]);
      mockPrisma.pledges.count.mockResolvedValue(0);
      mockPrisma.wishlist_contributions.aggregate.mockResolvedValue({
        _sum: { amount: null },
      });
      mockPrisma.wishlist_contributions.count.mockResolvedValue(0);

      const stats = await getUserDonorGivingStats("user-1");
      expect(stats).toEqual({
        givenSoFar: 0,
        causesGiven: 0,
        wishlistsGiven: 0,
        campaignsBacked: 0,
        wishlistGifts: 0,
        livePledges: 0,
      });
    });

    it("appends wishlist gifts to the giving total and breaks them out", async () => {
      mockPrisma.donation.aggregate.mockResolvedValue({
        _sum: { amount: 50000 },
      });
      mockPrisma.donation.findMany.mockResolvedValue([
        { causeId: "cause-1" },
        { causeId: "cause-2" },
      ]);
      mockPrisma.pledges.count.mockResolvedValue(3);
      mockPrisma.wishlist_contributions.aggregate.mockResolvedValue({
        _sum: { amount: 2500 },
      });
      mockPrisma.wishlist_contributions.count.mockResolvedValue(1);

      const stats = await getUserDonorGivingStats("user-1");
      expect(stats).toEqual({
        givenSoFar: 52500,
        causesGiven: 50000,
        wishlistsGiven: 2500,
        campaignsBacked: 2,
        wishlistGifts: 1,
        livePledges: 3,
      });
    });
  });

  describe("getPlatformWeeklyDeliveredStats", () => {
    it("returns weekly delivered amount and campaigns count", async () => {
      mockPrisma.donation.aggregate.mockResolvedValue({
        _sum: { amount: 18400000 },
      });
      mockPrisma.donation.findMany.mockResolvedValue(
        Array.from({ length: 62 }, (_, index) => ({ causeId: `c${index}` })),
      );

      const stats = await getPlatformWeeklyDeliveredStats();
      expect(stats).toEqual({
        amount: 18400000,
        campaignsCount: 62,
      });
    });
  });
});

describe("profile activity failures", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    mockPrisma.cause_edits.findMany.mockResolvedValue([]);
    mockPrisma.donation.count.mockResolvedValue(0);
  });
  it("counts completed signatures for the authenticated person", async () => {
    mockPrisma.signatures.count.mockResolvedValueOnce(3);
    expect(await getPetitionsSignedCount("user-1")).toBe(3);
    expect(mockPrisma.signatures.count).toHaveBeenCalledWith({
      where: { user_id: "user-1", status: "completed" },
    });
  });
  it("rejects access to another person's signatures", async () => {
    await expect(getPetitionsSignedCount("user-2")).rejects.toThrow(
      "You can only view your own petition signatures.",
    );
    expect(mockPrisma.signatures.count).not.toHaveBeenCalled();
  });
  it("preserves signature count failures instead of showing zero", async () => {
    const error = new Error("Signature count unavailable");
    mockPrisma.signatures.count.mockRejectedValueOnce(error);
    await expect(getPetitionsSignedCount("user-1")).rejects.toBe(error);
  });
  it("preserves giving failures instead of showing zero", async () => {
    const error = new Error("Giving totals unavailable");
    mockPrisma.donation.aggregate.mockRejectedValueOnce(error);
    await expect(getUserDonorGivingStats("user-1")).rejects.toBe(error);
  });
});
