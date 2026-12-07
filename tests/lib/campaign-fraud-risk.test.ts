/** @jest-environment node */
jest.mock("next/cache", () => ({
  unstable_cache: (load: () => unknown) => load,
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findMany: jest.fn(), groupBy: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn(),
    kyc_verifications: {
      findMany: jest.fn().mockResolvedValue([{ user_id: "creator" }]),
    },
    campaign_proof_updates: { groupBy: jest.fn().mockResolvedValue([]) },
    admin_audit_entries: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

import { prisma } from "@/lib/prisma";
import { getFraudRiskData } from "@/lib/campaign-analytics/fraud-risk";

it("scores a campaign from its creator's gifts, top donor and early money", async () => {
  const launched = new Date("2026-10-01T00:00:00Z");
  (prisma.cause.findMany as jest.Mock)
    .mockResolvedValueOnce([
      {
        id: "campaign",
        userId: "creator",
        title: "Campaign",
        description: null,
        image: null,
        goal: 1000,
        raised: 1300,
        createdAt: launched,
        start_date: launched,
        compliance_paused: false,
        compliance_paused_at: null,
        user: {
          id: "creator",
          fullName: "Creator Name",
          email: "creator@example.com",
          createdAt: new Date("2020-01-01"),
          accountName: null,
          isBlocked: false,
        },
      },
    ])
    .mockResolvedValueOnce([]);
  (prisma.$queryRaw as jest.Mock).mockResolvedValue([
    {
      id: "campaign",
      donors: 3,
      total: 1300,
      top: 1000,
      own: 200,
      early: 1300,
    },
  ]);

  const result = await getFraudRiskData();
  expect(
    (prisma.cause.findMany as jest.Mock).mock.calls[0][0].where.deleted_at,
  ).toBeNull();
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0]).toMatchObject({ donors: 3, score: 52 });
  expect(result.rows[0].signals).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        key: "self_donation",
        detail: expect.stringContaining("200"),
      }),
      expect.objectContaining({ key: "donor_concentration" }),
      expect.objectContaining({ key: "fast_raise" }),
    ]),
  );
});
