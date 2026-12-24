/** @jest-environment node */

import { createHash } from "node:crypto";
import {
  claimWishlistGifts,
  requestWishlistGiftClaim,
} from "@/actions/wishlists/wishlist-claim-actions";
import { getSessionUser } from "@/lib/auth/session-user";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { prisma } from "@/lib/prisma";
import { sendWishlistGiftClaimEmail } from "@/services/mail";

jest.mock("@/lib/auth/session-user", () => ({ getSessionUser: jest.fn() }));
jest.mock("@/lib/api/rate-limit", () => ({ checkRateLimit: jest.fn() }));
jest.mock("@prisma/client", () => ({
  Prisma: {
    sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({
      text: strings.join("?"),
      values,
    }),
  },
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    verificationToken: { deleteMany: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
    $executeRaw: jest.fn(),
  },
}));
jest.mock("@/services/mail", () => ({
  sendWishlistGiftClaimEmail: jest.fn(),
}));

const mockSession = jest.mocked(getSessionUser);
const mockLimit = jest.mocked(checkRateLimit);
const mockUser = prisma.user.findUnique as jest.Mock;
const mockDelete = prisma.verificationToken.deleteMany as jest.Mock;
const mockCreate = prisma.verificationToken.create as jest.Mock;
const mockTransaction = prisma.$transaction as jest.Mock;
const mockExecute = prisma.$executeRaw as jest.Mock;
const mockMail = jest.mocked(sendWishlistGiftClaimEmail);

const id = "11111111-1111-1111-1111-111111111111";
const email = "Guest_123@example.com";
const code = "0123456789abcdef";
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const identifier = `wishlist-gift-claim:${id}:${email.toLowerCase()}`;

beforeEach(() => {
  jest.resetAllMocks();
  mockSession.mockResolvedValue({ id, email: "stale@example.com", name: null });
  mockLimit.mockReturnValue({ limited: false, retryAfterSec: 0 });
  mockUser.mockResolvedValue({ email, isBlocked: false });
  mockDelete.mockResolvedValue({ count: 1 });
  mockCreate.mockResolvedValue({});
  mockTransaction.mockImplementation((input) =>
    typeof input === "function" ? input(prisma) : Promise.all(input),
  );
  mockExecute.mockResolvedValue(2);
  mockMail.mockResolvedValue({ success: true, messageId: "message" });
});

it("does not send codes or claim gifts for signed-out users", async () => {
  mockSession.mockResolvedValue(null);
  expect((await requestWishlistGiftClaim()).success).toBe(false);
  expect((await claimWishlistGifts({ code })).success).toBe(false);
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockExecute).not.toHaveBeenCalled();
});

it("emails the current account address and stores only a purpose-bound, expiring digest", async () => {
  expect(await requestWishlistGiftClaim()).toEqual({ success: true });
  const mail = mockMail.mock.calls[0][0];
  expect(mail.email).toBe(email);
  expect(mail.code).toMatch(/^[0-9a-f]{16}$/);
  expect(mockDelete).toHaveBeenCalledWith({ where: { identifier } });
  expect(mockCreate).toHaveBeenCalledWith({
    data: {
      identifier,
      token: digest(mail.code),
      expires: expect.any(Date),
    },
  });
  const expires = mockCreate.mock.calls[0][0].data.expires as Date;
  expect(expires.getTime() - Date.now()).toBeGreaterThan(9 * 60 * 1000);
});

it("removes the issued token if the confirmation email could not be sent", async () => {
  mockMail.mockResolvedValue({ success: false, error: new Error("SMTP") });
  const result = await requestWishlistGiftClaim();
  expect(result.success).toBe(false);
  expect(mockDelete).toHaveBeenLastCalledWith({
    where: { identifier, token: digest(mockMail.mock.calls[0][0].code) },
  });
});

it("requires a single-use unexpired code and updates only completed unclaimed gifts with exact case-insensitive email equality", async () => {
  const result = await claimWishlistGifts({
    code: code.toUpperCase(),
    userId: "other",
    email: "other@example.com",
  });
  expect(result).toEqual({ success: true, count: 2 });
  expect(mockDelete).toHaveBeenCalledWith({
    where: {
      identifier,
      token: digest(code),
      expires: { gt: expect.any(Date) },
    },
  });
  const [{ text, values }] = mockExecute.mock.calls[0];
  expect(text).toContain("SET user_id = ?");
  expect(text).toContain("WHERE user_id IS NULL");
  expect(text).toContain("status = 'completed'");
  expect(text).toContain("LOWER(email) = LOWER(?)");
  expect(text).not.toContain("is_anonymous =");
  expect(values).toEqual([id, email]);
  expect(mockTransaction).toHaveBeenCalledWith(expect.any(Function), {
    isolationLevel: "Serializable",
  });

  mockDelete.mockResolvedValue({ count: 0 });
  expect((await claimWishlistGifts({ code })).success).toBe(false);
  expect(mockExecute).toHaveBeenCalledTimes(1);
});

it("never claims a gift with a wrong, expired or previously consumed code", async () => {
  mockDelete.mockResolvedValue({ count: 0 });
  const result = await claimWishlistGifts({ code });
  expect(result.success).toBe(false);
  expect(mockExecute).not.toHaveBeenCalled();
});

it("binds the claim to the current account email, so a code issued before an email change cannot be used", async () => {
  mockUser.mockResolvedValue({
    email: "changed@example.com",
    isBlocked: false,
  });
  mockDelete.mockResolvedValue({ count: 0 });
  expect((await claimWishlistGifts({ code })).success).toBe(false);
  expect(mockDelete).toHaveBeenCalledWith({
    where: {
      identifier: `wishlist-gift-claim:${id}:changed@example.com`,
      token: digest(code),
      expires: { gt: expect.any(Date) },
    },
  });
  expect(mockExecute).not.toHaveBeenCalled();
});

it("rejects malformed codes and rate-limited requests", async () => {
  expect((await claimWishlistGifts({ code: "123" })).success).toBe(false);
  mockLimit.mockReturnValue({ limited: true, retryAfterSec: 10 });
  expect((await requestWishlistGiftClaim()).success).toBe(false);
  expect((await claimWishlistGifts({ code })).success).toBe(false);
  expect(mockTransaction).not.toHaveBeenCalled();
});

it("rejects blocked accounts", async () => {
  mockUser.mockResolvedValue({ email, isBlocked: true });
  expect((await requestWishlistGiftClaim()).success).toBe(false);
  expect((await claimWishlistGifts({ code })).success).toBe(false);
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockExecute).not.toHaveBeenCalled();
});
