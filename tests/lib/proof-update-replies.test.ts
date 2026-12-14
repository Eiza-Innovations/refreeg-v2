/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { POST } from "@/app/api/mobile/causes/[id]/proof-updates/route";
import {
  listOpenProofRequirements,
  pendingMilestonesFor,
} from "@/lib/causes/proof-compliance";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { parseProofMilestone } from "@/lib/causes/proof-constants";
import { createProofUpdate } from "@/lib/causes/proof-updates";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));

const mockTx = {
  campaign_proof_updates: {
    create: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
  campaign_proof_requirements: {
    findFirst: jest.fn(),
    updateMany: jest.fn(),
  },
};

jest.mock("react", () => ({
  ...jest.requireActual("react"),
  cache: (fn: unknown) => fn,
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findUnique: jest.fn() },
    campaign_proof_requirements: { findMany: jest.fn() },
    campaign_proof_updates: { findMany: jest.fn() },
    $transaction: jest.fn((fn: (tx: typeof mockTx) => Promise<unknown>) =>
      fn(mockTx),
    ),
  },
}));

const causeId = "22222222-2222-2222-2222-222222222222";
const userId = "user-owner";

function makeRequest(body: unknown) {
  return new NextRequest(
    `http://localhost/api/mobile/causes/${causeId}/proof-updates`,
    {
      method: "POST",
      headers: { authorization: "Bearer token" },
      body: JSON.stringify(body),
    },
  );
}

describe("proof update reply flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authenticateMobileRequest as jest.Mock).mockResolvedValue({
      user: { id: userId },
    });
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      id: causeId,
      userId,
      title: "Clean Water",
    });
    mockTx.campaign_proof_updates.create.mockResolvedValue({
      id: "new-update-1",
      milestone: 25,
      status: "pending",
    });
    mockTx.campaign_proof_updates.findMany.mockResolvedValue([]);
    mockTx.campaign_proof_requirements.findFirst.mockResolvedValue(null);
  });

  it("validates milestones against 25, 50, 75, 100", () => {
    expect(parseProofMilestone(25)).toEqual({ ok: true, milestone: 25 });
    expect(parseProofMilestone("100")).toEqual({ ok: true, milestone: 100 });
    expect(parseProofMilestone("general")).toEqual({
      ok: true,
      milestone: null,
    });
    expect(parseProofMilestone(60).ok).toBe(false);
    expect(parseProofMilestone(25.5).ok).toBe(false);
  });

  it("rejects invalid milestones like 60 or 25.5 on mobile POST", async () => {
    for (const invalid of [60, 25.5]) {
      const response = await POST(
        makeRequest({
          milestone: invalid,
          description: "Bought pipes and fittings for the borehole project.",
          media: [`uploads/causes/${userId}/img.jpg`],
        }),
        { params: Promise.resolve({ id: causeId }) },
      );
      expect(response.status).toBe(400);
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("supersedes matching need_info receipt and moves requirement link on mobile reply", async () => {
    mockTx.campaign_proof_updates.findMany.mockResolvedValue([
      { id: "old-need-info-1" },
    ]);

    const response = await POST(
      makeRequest({
        milestone: 25,
        description: "Re-uploading clearer invoice with vendor details.",
        media: [`uploads/causes/${userId}/invoice.jpg`],
        receiptTitle: "Cement invoice",
        vendor: "Dangote Depot",
        amount: "50000",
      }),
      { params: Promise.resolve({ id: causeId }) },
    );

    expect(response.status).toBe(201);
    expect(mockTx.campaign_proof_updates.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          milestone: 25,
          receipt_title: "Cement invoice",
          vendor: "Dangote Depot",
          amount: 50000,
        }),
      }),
    );
    expect(mockTx.campaign_proof_updates.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["old-need-info-1"] } },
      data: { status: "superseded" },
    });
    expect(mockTx.campaign_proof_requirements.updateMany).toHaveBeenCalledWith({
      where: { submitted_update_id: { in: ["old-need-info-1"] } },
      data: { submitted_update_id: "new-update-1" },
    });
  });

  it("does not attach untagged (general) updates to a pending milestone requirement", async () => {
    await createProofUpdate({
      causeId,
      userId,
      milestone: null,
      description: "General progress update for all supporters.",
      media: [
        {
          type: "image",
          url: `uploads/causes/${userId}/img.jpg`,
          name: "img.jpg",
        },
      ],
    });

    expect(mockTx.campaign_proof_requirements.findFirst).not.toHaveBeenCalled();
  });

  it("includes milestones awaiting info in pendingMilestonesFor", () => {
    const result = pendingMilestonesFor(
      [
        {
          cause_id: causeId,
          milestone: 25,
          status: "submitted",
          deadline: new Date(),
          cause: { title: "Clean Water", compliance_paused: false },
          needInfo: { reason: "Blurry", message: "Upload clearer receipt" },
        },
        {
          cause_id: causeId,
          milestone: 50,
          status: "submitted",
          deadline: new Date(),
          cause: { title: "Clean Water", compliance_paused: false },
          needInfo: null,
        },
      ],
      causeId,
    );

    expect(result).toEqual([25]);
  });

  it("returns 400 for null JSON body and 404 for soft-deleted cause", async () => {
    const nullRes = await POST(makeRequest(null), {
      params: Promise.resolve({ id: causeId }),
    });
    expect(nullRes.status).toBe(400);

    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      id: causeId,
      userId,
      title: "Deleted",
      deleted_at: new Date(),
    });
    const deletedRes = await POST(
      makeRequest({
        milestone: 25,
        description: "Bought pipes and fittings for the borehole project.",
        media: [`uploads/causes/${userId}/img.jpg`],
      }),
      { params: Promise.resolve({ id: causeId }) },
    );
    expect(deletedRes.status).toBe(404);
  });

  it("attaches needInfo metadata in listOpenProofRequirements", async () => {
    (
      prisma.campaign_proof_requirements.findMany as jest.Mock
    ).mockResolvedValue([
      {
        cause_id: causeId,
        milestone: 25,
        status: "submitted",
        deadline: new Date("2026-12-20T00:00:00Z"),
        submitted_update_id: "upd-need-info",
        cause: { title: "Clean Water", compliance_paused: false },
      },
    ]);
    (prisma.campaign_proof_updates.findMany as jest.Mock).mockResolvedValue([
      {
        id: "upd-need-info",
        info_request_reason: "Blurry photo",
        info_request_message: "Please upload a clearer receipt.",
      },
    ]);

    const result = await listOpenProofRequirements(userId);
    expect(result).toHaveLength(1);
    expect(result[0].needInfo).toEqual({
      reason: "Blurry photo",
      message: "Please upload a clearer receipt.",
    });
  });
});
