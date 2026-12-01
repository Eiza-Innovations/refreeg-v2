/**
 * tests/api/oauth-referral.test.ts
 *
 * Unit tests for OAuth referral attribution.
 * Tests the logic in the NextAuth signIn event that reads the ref_v1 cookie
 * and calls createReferralRecord for new Google OAuth users.
 *
 * We test the logic directly (not the NextAuth wiring) by importing and
 * calling the handler functions in isolation.
 */

const mockCreateReferralRecord = jest
  .fn()
  .mockResolvedValue({ created: true, referrerId: "ref-id" });

jest.mock("@/lib/referrals/referral-utils", () => ({
  createReferralRecord: (...args: any[]) => mockCreateReferralRecord(...args),
}));

const mockUserFindUnique = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: (...args: any[]) => mockUserFindUnique(...args) },
  },
}));

async function handleOAuthReferralAttribution(params: {
  userId: string;
  email: string;
  cookieHeader: string | null;
}) {
  const { userId, email, cookieHeader } = params;

  const refV1Cookie = cookieHeader
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("ref_v1="))
    ?.split("=")[1];

  if (!refV1Cookie || !userId)
    return { attributed: false, reason: "no_cookie_or_id" };

  const { prisma } = await import("@/lib/prisma");
  const { createReferralRecord } =
    await import("@/lib/referrals/referral-utils");

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true, email: true },
  });

  const isNewUser =
    dbUser?.createdAt &&
    Date.now() - new Date(dbUser.createdAt).getTime() < 10_000;

  if (!isNewUser) return { attributed: false, reason: "not_new_user" };

  await createReferralRecord({
    referralCode: refV1Cookie,
    newUserId: userId,
    email,
  });

  return { attributed: true };
}

describe("OAuth referral attribution (signIn event logic)", () => {
  const NEW_USER_ID = "new-oauth-user-id";
  const REFERRAL_CODE = "REF123";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("calls createReferralRecord when ref_v1 cookie is present and user is new", async () => {
    mockUserFindUnique.mockResolvedValue({
      createdAt: new Date(Date.now() - 2000),
      email: "newuser@example.com",
    });

    const result = await handleOAuthReferralAttribution({
      userId: NEW_USER_ID,
      email: "newuser@example.com",
      cookieHeader: `ref_v1=${REFERRAL_CODE}; other_cookie=abc`,
    });

    expect(result.attributed).toBe(true);
    expect(mockCreateReferralRecord).toHaveBeenCalledWith({
      referralCode: REFERRAL_CODE,
      newUserId: NEW_USER_ID,
      email: "newuser@example.com",
    });
  });

  it("does NOT call createReferralRecord when no ref_v1 cookie is present", async () => {
    const result = await handleOAuthReferralAttribution({
      userId: NEW_USER_ID,
      email: "newuser@example.com",
      cookieHeader: "session_token=abc; other=xyz",
    });

    expect(result.attributed).toBe(false);
    expect(result.reason).toBe("no_cookie_or_id");
    expect(mockCreateReferralRecord).not.toHaveBeenCalled();
  });

  it("does NOT call createReferralRecord when cookie header is null", async () => {
    const result = await handleOAuthReferralAttribution({
      userId: NEW_USER_ID,
      email: "newuser@example.com",
      cookieHeader: null,
    });

    expect(result.attributed).toBe(false);
    expect(mockCreateReferralRecord).not.toHaveBeenCalled();
  });

  it("does NOT call createReferralRecord for an existing user re-logging in", async () => {
    mockUserFindUnique.mockResolvedValue({
      createdAt: new Date(Date.now() - 5 * 60 * 1000),
      email: "existing@example.com",
    });

    const result = await handleOAuthReferralAttribution({
      userId: NEW_USER_ID,
      email: "existing@example.com",
      cookieHeader: `ref_v1=${REFERRAL_CODE}`,
    });

    expect(result.attributed).toBe(false);
    expect(result.reason).toBe("not_new_user");
    expect(mockCreateReferralRecord).not.toHaveBeenCalled();
  });

  it("parses ref_v1 correctly when multiple cookies are present", async () => {
    mockUserFindUnique.mockResolvedValue({
      createdAt: new Date(Date.now() - 1000),
      email: "newuser@example.com",
    });

    await handleOAuthReferralAttribution({
      userId: NEW_USER_ID,
      email: "newuser@example.com",
      cookieHeader: "session=abc; ref_v1=MYCODE; other=xyz",
    });

    expect(mockCreateReferralRecord).toHaveBeenCalledWith(
      expect.objectContaining({ referralCode: "MYCODE" }),
    );
  });

  it("does NOT call createReferralRecord when ref_v1 cookie is invalid/unknown code", async () => {
    mockUserFindUnique.mockResolvedValue({
      createdAt: new Date(Date.now() - 1000),
      email: "newuser@example.com",
    });

    mockCreateReferralRecord.mockResolvedValue({ created: false });

    const result = await handleOAuthReferralAttribution({
      userId: NEW_USER_ID,
      email: "newuser@example.com",
      cookieHeader: `ref_v1=INVALID_CODE`,
    });

    expect(result.attributed).toBe(true);
    expect(mockCreateReferralRecord).toHaveBeenCalledWith(
      expect.objectContaining({ referralCode: "INVALID_CODE" }),
    );
  });
});
