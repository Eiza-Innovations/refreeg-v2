/** @jest-environment node */
import { NextRequest } from "next/server";
import { POST } from "@/app/api/cron/kyc-reconcile/route";
import { prisma } from "@/lib/prisma";
import { syncDiditSessionForRow } from "@/lib/didit-processing";

jest.mock("@/lib/prisma", () => ({
  prisma: { kyc_verifications: { findMany: jest.fn(), updateMany: jest.fn() } },
}));
jest.mock("@/lib/didit-processing", () => ({
  syncDiditSessionForRow: jest.fn(),
}));

const request = (token: string) =>
  new NextRequest("http://localhost/api/cron/kyc-reconcile", {
    headers: { authorization: `Bearer ${token}` },
  });
const secret = process.env.CRON_SECRET;
beforeEach(() => {
  jest.resetAllMocks();
  process.env.CRON_SECRET = "test-secret";
});
afterAll(() => {
  if (secret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = secret;
});

it("rejects an unauthorized caller before reading or writing KYC", async () => {
  expect((await POST(request("wrong"))).status).toBe(401);
  expect(prisma.kyc_verifications.findMany).not.toHaveBeenCalled();
  expect(syncDiditSessionForRow).not.toHaveBeenCalled();
});

it("awaits every bounded sync and rotates open attempts even when one fails", async () => {
  const rows = [
    { id: "a", user_id: "u1", status: "pending", document_url: "s1" },
    { id: "b", user_id: "u2", status: "resubmitted", document_url: "s2" },
  ];
  jest
    .mocked(prisma.kyc_verifications.findMany)
    .mockResolvedValue(rows as never);
  let finish: (value: boolean) => void = () => {};
  jest
    .mocked(syncDiditSessionForRow)
    .mockRejectedValueOnce(new Error("Didit unavailable"))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  const response = POST(request("test-secret"));
  await Promise.resolve();
  expect(prisma.kyc_verifications.updateMany).not.toHaveBeenCalled();
  finish(true);
  expect(await (await response).json()).toEqual({ attempted: 2, failed: 1 });
  expect(prisma.kyc_verifications.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      take: 8,
      orderBy: [{ updated_at: "asc" }, { id: "asc" }],
    }),
  );
  expect(prisma.kyc_verifications.updateMany).toHaveBeenCalledWith({
    where: { id: { in: ["a", "b"] } },
    data: { updated_at: expect.any(Date) },
  });
});
