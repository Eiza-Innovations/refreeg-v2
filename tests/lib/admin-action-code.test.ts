/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    adminActionCode: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  },
}));

import { prisma } from "@/lib/prisma";
import { hashOtpCode } from "@/lib/auth/otp";
import {
  consumeAdminActionCode,
  issueAdminActionCode,
} from "@/lib/auth/admin-action-code";

const codes = prisma.adminActionCode as unknown as Record<string, jest.Mock>;
const inTenMinutes = () => new Date(Date.now() + 10 * 60_000);

describe("admin action codes", () => {
  const secret = process.env.AUTH_SECRET;

  beforeAll(() => {
    process.env.AUTH_SECRET = "test-secret";
  });
  afterAll(() => {
    process.env.AUTH_SECRET = secret;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.$transaction as jest.Mock).mockImplementation((run) => run(prisma));
  });

  it("won't send a second code within a minute", async () => {
    codes.findFirst.mockResolvedValue({ createdAt: new Date() });
    expect(await issueAdminActionCode("u1")).toEqual({
      error: "A code was just sent. Wait a minute before asking again.",
    });
    expect(codes.create).not.toHaveBeenCalled();
  });

  it("stores only the hash of a new code", async () => {
    codes.findFirst.mockResolvedValue(null);
    const issued = await issueAdminActionCode("u1");
    if (!("code" in issued)) throw new Error("expected a code");

    expect(issued.code).toMatch(/^\d{6}$/);
    expect(codes.create.mock.calls[0][0].data.codeHash).toBe(
      hashOtpCode(issued.code),
    );
  });

  const stored = () => ({
    id: "c1",
    codeHash: hashOtpCode("111111"),
    expiresAt: inTenMinutes(),
  });
  const claim = {
    where: { id: "c1", usedAt: null, attempts: { lt: 5 } },
    data: { attempts: { increment: 1 } },
  };

  it("counts a try before comparing the code", async () => {
    codes.findFirst.mockResolvedValue(stored());
    codes.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await consumeAdminActionCode("u1", "222222")).toBe(
      "That code is wrong.",
    );
    expect(codes.updateMany).toHaveBeenCalledWith(claim);
  });

  it("refuses even the right code once the tries are used up", async () => {
    codes.findFirst.mockResolvedValue(stored());
    codes.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await consumeAdminActionCode("u1", "111111")).toBe(
      "Too many wrong codes. Send a new one.",
    );
  });

  it("spends a right code once", async () => {
    codes.findFirst.mockResolvedValue(stored());
    codes.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    expect(await consumeAdminActionCode("u1", "111111")).toBeNull();
    expect(await consumeAdminActionCode("u1", "111111")).toBe(
      "That code was already used. Send a new one.",
    );
  });
});
