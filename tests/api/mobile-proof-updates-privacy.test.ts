/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { GET } from "@/app/api/mobile/causes/[id]/proof-updates/route";
import { listApprovedProofUpdates } from "@/lib/causes/proof-updates";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findUnique: jest.fn() },
    campaign_proof_updates: { findMany: jest.fn() },
  },
}));

const causeId = "22222222-2222-2222-2222-222222222222";
const findMany = prisma.campaign_proof_updates.findMany as jest.Mock;
const privateFields = [
  "vendor",
  "amount",
  "invoice_number",
  "verified_amount",
  "rejection_reason",
];

const get = (headers?: HeadersInit) =>
  GET(new NextRequest("http://localhost/proof-updates", { headers }), {
    params: Promise.resolve({ id: causeId }),
  });

const expectPublicSelect = () => {
  const { select } = findMany.mock.calls[0][0];
  expect(select).toBeDefined();
  for (const field of privateFields) expect(select).not.toHaveProperty(field);
};

describe("proof update privacy", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    findMany.mockResolvedValue([]);
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      id: causeId,
      userId: "owner",
    });
  });

  it("keeps receipt details off the public timeline", async () => {
    await listApprovedProofUpdates(causeId);
    expectPublicSelect();
  });

  it("keeps receipt details from anonymous API callers", async () => {
    await get();
    expectPublicSelect();
  });

  it("returns the full row to the owner", async () => {
    (authenticateMobileRequest as jest.Mock).mockResolvedValue({
      user: { id: "owner" },
    });
    await get({ authorization: "Bearer token" });
    expect(findMany.mock.calls[0][0].select).toBeUndefined();
  });
});
