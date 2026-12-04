/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    signatures: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      aggregate: jest.fn(),
      groupBy: jest.fn(),
    },
    petitions: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/services/mail", () => ({
  sendPetitionGoalReachedEmail: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import {
  checkUserSignature,
  listSignaturesForPetition,
  getPetitionSignatureTotals,
} from "@/lib/petitions/signature-queries";

const mockPrisma = prisma as unknown as {
  signatures: {
    findFirst: jest.Mock;
    create: jest.Mock;
    findMany: jest.Mock;
    aggregate: jest.Mock;
    groupBy: jest.Mock;
  };
  petitions: { findUnique: jest.Mock };
  user: { findUnique: jest.Mock };
  $transaction: jest.Mock;
};

const signatureRecord = {
  id: "sig-1",
  petition_id: "petition-1",
  user_id: "user-1",
  amount: 1,
  name: "Jane Doe",
  email: "jane@test.com",
  message: "Support!",
  is_anonymous: false,
  status: "completed",
  created_at: new Date("2026-01-15T10:00:00.000Z"),
};

describe("signature-queries", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("checkUserSignature", () => {
    it("returns true when user has already signed", async () => {
      mockPrisma.signatures.findFirst.mockResolvedValue({ id: "sig-1" });

      const result = await checkUserSignature("petition-1", "user-1");

      expect(result).toBe(true);
    });

    it("returns false when user has not signed", async () => {
      mockPrisma.signatures.findFirst.mockResolvedValue(null);

      const result = await checkUserSignature("petition-1", "user-1");

      expect(result).toBe(false);
    });
  });

  describe("listSignaturesForPetition", () => {
    it.each([
      "abc",
      "Growth.png",
      "",
      "550e8400-e29b-41d4-a716-44665544000z",
      "550e8400-e29b-41d4-a716-446655440000\n",
    ])("rejects invalid ID %s without querying Prisma", async (id) => {
      await expect(listSignaturesForPetition(id)).resolves.toEqual([]);
      expect(mockPrisma.signatures.findMany).not.toHaveBeenCalled();
    });

    it("returns signatures with ISO date strings", async () => {
      mockPrisma.signatures.findMany.mockResolvedValue([signatureRecord]);

      const result = await listSignaturesForPetition(
        "550e8400-e29b-41d4-a716-446655440000",
      );

      expect(result).toHaveLength(1);
      expect(result[0].amount).toBe(1);
      expect(result[0].created_at).toBe("2026-01-15T10:00:00.000Z");
      const { select } = mockPrisma.signatures.findMany.mock.calls[0][0];
      expect(select.email).toBeUndefined();
      expect(select.receipt_url).toBeUndefined();
    });
  });

  describe("getPetitionSignatureTotals", () => {
    it("returns counts and totals for many petitions in one grouped query", async () => {
      mockPrisma.signatures.groupBy.mockResolvedValue([
        {
          petition_id: "p1",
          _count: { petition_id: 3 },
          _sum: { amount: 1500 },
        },
        {
          petition_id: "p2",
          _count: { petition_id: 1 },
          _sum: { amount: null },
        },
      ]);

      const totals = await getPetitionSignatureTotals(["p1", "p2", "p3"]);

      expect(totals).toEqual({
        p1: { signerCount: 3, totalAmount: 1500 },
        p2: { signerCount: 1, totalAmount: 0 },
      });
      expect(mockPrisma.signatures.groupBy).toHaveBeenCalledTimes(1);
      expect(mockPrisma.signatures.findMany).not.toHaveBeenCalled();
    });

    it("skips the query when there are no petitions", async () => {
      expect(await getPetitionSignatureTotals([])).toEqual({});
      expect(mockPrisma.signatures.groupBy).not.toHaveBeenCalled();
    });
  });
});
