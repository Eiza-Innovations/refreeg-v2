/** @jest-environment node */
jest.mock("next/cache", () => ({
  unstable_cache: (load: () => unknown) => load,
}));
jest.mock("@/lib/auth/admin-auth", () => ({
  requireAdminOrManager: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findMany: jest.fn(), groupBy: jest.fn().mockResolvedValue([]) },
    donation: { findMany: jest.fn() },
    crypto_donations: { findMany: jest.fn() },
    kyc_verifications: {
      findMany: jest.fn().mockResolvedValue([{ user_id: "creator" }]),
    },
    campaign_proof_updates: { groupBy: jest.fn().mockResolvedValue([]) },
    admin_audit_entries: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

import { prisma } from "@/lib/prisma";
import { getFraudRiskData } from "@/actions/admin/campaign-risk-actions";

it("combines fiat and crypto gifts without counting the same signed-in donor twice", async () => {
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
  (prisma.donation.findMany as jest.Mock).mockResolvedValue([
    {
      causeId: "campaign",
      userId: "creator",
      email: "creator@example.com",
      amount: 50,
      createdAt: launched,
    },
    {
      causeId: "campaign",
      userId: "alice",
      email: "alice@example.com",
      amount: 1000,
      createdAt: launched,
    },
  ]);
  (prisma.crypto_donations.findMany as jest.Mock).mockResolvedValue([
    {
      cause_id: "campaign",
      user_id: "creator",
      amount_in_naira: 150,
      created_at: launched,
    },
    {
      cause_id: "campaign",
      user_id: null,
      donor_wallet_address: "wallet",
      tx_signature: "tx",
      amount_in_naira: 100,
      created_at: launched,
    },
  ]);

  const result = await getFraudRiskData();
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
