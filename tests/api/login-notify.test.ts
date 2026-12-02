jest.mock("next/server", () => ({
  NextResponse: {
    json: (
      body: unknown,
      init?: { status?: number; headers?: Record<string, string> },
    ) => ({
      status: init?.status ?? 200,
      headers: init?.headers ?? {},
      json: async () => body,
    }),
  },
}));

const mockFindUnique = jest.fn();
const mockUpdate = jest.fn();
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
  },
}));

const mockSendLoginNotificationEmail = jest.fn();
jest.mock("@/services/mail", () => ({
  sendLoginNotificationEmail: (...args: unknown[]) =>
    mockSendLoginNotificationEmail(...args),
}));

import { POST } from "@/app/api/auth/login-notify/route";

function makePostReq(
  body: Record<string, unknown>,
  headerMap: Record<string, string>,
): Request {
  return {
    headers: new Headers(headerMap),
    json: async () => body,
  } as unknown as Request;
}

describe("POST /api/auth/login-notify hardening", () => {
  const originalKey = process.env.INTERNAL_API_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.INTERNAL_API_KEY = "test-internal-api-key";
  });

  afterAll(() => {
    if (originalKey === undefined) {
      delete process.env.INTERNAL_API_KEY;
    } else {
      process.env.INTERNAL_API_KEY = originalKey;
    }
  });

  it("rejects callers without a valid x-internal-api-key", async () => {
    const noHeader = await POST(
      makePostReq(
        { email: "victim@example.com", userName: "AttackerText" },
        { "x-forwarded-for": "198.51.100.10" },
      ),
    );
    expect(noHeader.status).toBe(403);

    const badHeader = await POST(
      makePostReq(
        { email: "victim@example.com", userName: "AttackerText" },
        {
          "x-forwarded-for": "198.51.100.11",
          "x-internal-api-key": "wrong-secret",
        },
      ),
    );
    expect(badHeader.status).toBe(403);

    const badJson = await POST({
      headers: new Headers({
        "x-forwarded-for": "198.51.100.15",
        "x-internal-api-key": "test-internal-api-key",
      }),
      json: async () => {
        throw new SyntaxError("Unexpected token");
      },
    } as unknown as Request);
    expect(badJson.status).toBe(400);
    expect(mockSendLoginNotificationEmail).not.toHaveBeenCalled();
  });

  it("returns 200 without sending email or failing when account does not exist", async () => {
    mockFindUnique.mockResolvedValueOnce(null);

    const res = await POST(
      makePostReq(
        {
          email: "missing@example.com",
          userName: "Missing",
          device: "Unknown",
          userAgent: "ua-1",
        },
        {
          "x-forwarded-for": "198.51.100.12",
          "x-internal-api-key": "test-internal-api-key",
        },
      ),
    );

    expect(res.status).toBe(200);
    expect(mockSendLoginNotificationEmail).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("sends notification email and updates userAgent only for existing account on new device", async () => {
    mockFindUnique.mockResolvedValueOnce({ lastLoginUserAgent: "old-ua" });

    const res = await POST(
      makePostReq(
        {
          email: "real@example.com",
          userName: "Real User",
          device: "Chrome",
          userAgent: "new-ua",
        },
        {
          "x-forwarded-for": "198.51.100.13",
          "x-internal-api-key": "test-internal-api-key",
        },
      ),
    );

    expect(res.status).toBe(200);
    expect(mockSendLoginNotificationEmail).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { email: "real@example.com" },
      data: { lastLoginUserAgent: "new-ua" },
    });
  });

  it("rate limits excessive requests per IP", async () => {
    mockFindUnique.mockResolvedValue({ lastLoginUserAgent: "same-ua" });

    for (let i = 0; i < 20; i++) {
      const ok = await POST(
        makePostReq(
          {
            email: "real@example.com",
            userName: "Real User",
            userAgent: "same-ua",
          },
          {
            "x-forwarded-for": "198.51.100.14",
            "x-internal-api-key": "test-internal-api-key",
          },
        ),
      );
      expect(ok.status).toBe(200);
    }

    const blocked = await POST(
      makePostReq(
        {
          email: "real@example.com",
          userName: "Real User",
          userAgent: "same-ua",
        },
        {
          "x-forwarded-for": "198.51.100.14",
          "x-internal-api-key": "test-internal-api-key",
        },
      ),
    );
    expect(blocked.status).toBe(429);
  });
});
