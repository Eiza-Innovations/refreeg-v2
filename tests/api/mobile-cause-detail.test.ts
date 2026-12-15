/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { DELETE, GET, PUT } from "@/app/api/mobile/causes/[id]/route";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import {
  CauseDeleteBlockedError,
  removeCause,
} from "@/lib/causes/remove-cause";
import { countDonorsByCause } from "@/lib/donations/donor-counts";
import { getBlockedUserIds } from "@/lib/moderation/moderation-service";
import { listCommentsForCause } from "@/actions/causes/comment-actions";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));
jest.mock("@/lib/donations/donor-counts", () => ({
  countDonorsByCause: jest.fn(),
}));
jest.mock("@/lib/causes/remove-cause", () => {
  class CauseDeleteBlockedError extends Error {}
  return { CauseDeleteBlockedError, removeCause: jest.fn() };
});
jest.mock("@/lib/moderation/moderation-service", () => ({
  getBlockedUserIds: jest.fn(),
}));
jest.mock("@/actions/causes/comment-actions", () => ({
  listCommentsForCause: jest.fn(),
}));
jest.mock("@/lib/causes/proof-updates", () => ({
  listApprovedProofUpdates: jest.fn(async () => []),
}));
jest.mock("@/lib/api/mobile-cache", () => ({
  withMobileCache: jest.fn((_key, _ttl, load) => load()),
  invalidateMobileCachePrefix: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findUnique: jest.fn() },
    cause_edits: { findFirst: jest.fn() },
    donation: { findMany: jest.fn(), count: jest.fn() },
    pledges: { aggregate: jest.fn() },
    campaign_follows: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  },
}));

const id = "22222222-2222-2222-2222-222222222222";
const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const auth = authenticateMobileRequest as jest.Mock;

const row = {
  id,
  userId: "owner",
  title: "School supplies",
  slug: "school",
  description: "Books",
  category: "Education",
  goal: "1000",
  raised: "250",
  shared: null,
  status: "approved",
  rejectionReason: null,
  image: "cover.jpg",
  daysActive: 30,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
  start_date: null,
  end_date: null,
  paused: false,
  compliance_paused: false,
  user: { fullName: null, username: "ada", profilePhoto: null },
  sections: [],
  multimedia: null,
  videoLinks: [],
  trust_score: null,
  verified_status: null,
  summary: null,
  location: null,
  faqs: null,
};

const params = { params: Promise.resolve({ id }) };
const request = (method: string, body?: unknown, signedIn = false) =>
  new NextRequest("http://localhost/api/mobile/causes", {
    method,
    headers: signedIn ? { authorization: "Bearer token" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

beforeEach(() => {
  jest.clearAllMocks();
  auth.mockResolvedValue({ user: { id: "owner" } });
  db.cause.findUnique.mockResolvedValue(row);
  db.donation.findMany.mockResolvedValue([
    {
      id: "d1",
      causeId: id,
      amount: "50",
      tip_amount: null,
      name: "Ada",
      message: null,
      is_anonymous: true,
      status: "completed",
      createdAt: new Date("2026-01-03T00:00:00Z"),
    },
  ]);
  db.donation.count.mockResolvedValue(1);
  (countDonorsByCause as jest.Mock).mockResolvedValue({ [id]: 1 });
  db.pledges.aggregate.mockResolvedValue({ _sum: { amount: "75" } });
  db.campaign_follows.findFirst.mockResolvedValue(null);
  db.cause_edits.findFirst.mockResolvedValue(null);
  (getBlockedUserIds as jest.Mock).mockResolvedValue([]);
  (listCommentsForCause as jest.Mock).mockResolvedValue([
    { id: "c1", user_id: "blocked" },
    { id: "c2", user_id: "friend" },
  ]);
});

describe("GET mobile cause", () => {
  it("returns the public detail in the app's shape", async () => {
    const response = await GET(request("GET"), params);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchSnapshot();
  });

  it("hides a suspended campaign from everyone but its owner", async () => {
    db.cause.findUnique.mockResolvedValue({ ...row, compliance_paused: true });
    expect((await GET(request("GET"), params)).status).toBe(404);
    expect((await GET(request("GET", undefined, true), params)).status).toBe(
      200,
    );
  });

  it("filters blocked commenters and hides a blocked creator", async () => {
    auth.mockResolvedValue({ user: { id: "viewer" } });
    (getBlockedUserIds as jest.Mock).mockResolvedValue(["blocked"]);
    const body = await (
      await GET(request("GET", undefined, true), params)
    ).json();
    expect(JSON.stringify(body)).not.toContain('"c1"');

    (getBlockedUserIds as jest.Mock).mockResolvedValue(["owner"]);
    expect((await GET(request("GET", undefined, true), params)).status).toBe(
      404,
    );
  });
});

describe("PUT mobile cause", () => {
  const put = async (body: unknown) => {
    const response = await PUT(request("PUT", body, true), params);
    return { status: response.status, body: await response.json() };
  };

  it.each([
    [{ coverImageS3Key: "uploads/causes/other/x.jpg" }],
    [{ multimediaS3Keys: "nope" }],
    [{ sections: "nope" }],
    [{ startDate: "nope" }],
    [{ endDate: "nope" }],
    [{ startDate: "2026-02-02", endDate: "2026-02-01" }],
    [{ goal: -1 }],
  ])("rejects %j", async (body) => {
    expect(await put(body)).toMatchSnapshot();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a second pending edit and another user's cause", async () => {
    db.cause_edits.findFirst.mockResolvedValue({ id: "edit" });
    expect(await put({})).toMatchSnapshot();
    auth.mockResolvedValue({ user: { id: "intruder" } });
    expect(await put({})).toMatchSnapshot();
  });

  it("queues the edit and its sections for review", async () => {
    const tx = {
      $queryRaw: jest.fn(),
      cause_edits: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "edit" }),
      },
      cause_edit_sections: { createMany: jest.fn() },
    };
    db.$transaction = jest.fn((run) => run(tx)) as never;

    const result = await put({
      title: "New title",
      goal: 2000.4,
      startDate: "2026-02-01",
      endDate: "2026-02-11",
      sections: [{ heading: "Why" }],
    });

    expect(result.status).toBe(202);
    expect(tx.cause_edits.create.mock.calls[0][0]).toMatchSnapshot();
    expect(
      tx.cause_edit_sections.createMany.mock.calls[0][0],
    ).toMatchSnapshot();
  });
});

describe("PUT mobile cause racing another edit", () => {
  it("refuses an edit queued after the first check", async () => {
    const create = jest.fn();
    db.$transaction = jest.fn((run) =>
      run({
        $queryRaw: jest.fn(),
        cause_edits: {
          findFirst: jest.fn().mockResolvedValue({ id: "edit" }),
          create,
        },
      }),
    ) as never;

    const response = await PUT(request("PUT", {}, true), params);

    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("DELETE mobile cause", () => {
  it("removes only the owner's cause", async () => {
    auth.mockResolvedValue({ user: { id: "intruder" } });
    expect((await DELETE(request("DELETE"), params)).status).toBe(403);
    expect(removeCause).not.toHaveBeenCalled();

    auth.mockResolvedValue({ user: { id: "owner" } });
    expect((await DELETE(request("DELETE"), params)).status).toBe(200);
    expect(removeCause).toHaveBeenCalledWith(id);
  });

  it("returns 409 when cause deletion is blocked", async () => {
    auth.mockResolvedValue({ user: { id: "owner" } });
    (removeCause as jest.Mock).mockRejectedValueOnce(
      new CauseDeleteBlockedError("Cannot delete a cause with donations"),
    );

    const response = await DELETE(request("DELETE"), params);
    expect(response.status).toBe(409);
  });
});
