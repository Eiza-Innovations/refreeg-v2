jest.mock("next/server", () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      status: init?.status ?? 200,
      json: async () => body,
    }),
    redirect: (url: string, init?: { headers?: Record<string, string> }) => ({
      status: 307,
      headers: {
        location: url,
        ...(init?.headers ?? {}),
      },
    }),
  },
}));

const mockGeneratePresignedGetUrl = jest.fn();
jest.mock("@/lib/s3/s3-utils", () => {
  const actual = jest.requireActual("@/lib/s3/s3-utils");
  return {
    ...actual,
    generatePresignedGetUrl: (...args: unknown[]) =>
      mockGeneratePresignedGetUrl(...args),
  };
});

jest.mock("@/lib/media/cause-image-render", () => {
  const actual = jest.requireActual("@/lib/media/cause-image-render");
  return {
    ...actual,
    loadProcessedImage: jest.fn(),
  };
});

const mockGetSessionUser = jest.fn();
jest.mock("@/lib/auth/session-user", () => ({
  getSessionUser: () => mockGetSessionUser(),
}));

const mockIsManager = jest.fn();
jest.mock("@/lib/auth/admin-auth", () => ({
  isAdminOrManager: (userId: string) => mockIsManager(userId),
}));

import { GET } from "@/app/api/s3/image/route";

function makeGetReq(url: string): Request {
  return { url } as unknown as Request;
}

describe("GET /api/s3/image security boundary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGeneratePresignedGetUrl.mockResolvedValue(
      "https://refreeg-media.s3.us-east-1.amazonaws.com/signed",
    );
    mockGetSessionUser.mockResolvedValue(null);
    mockIsManager.mockResolvedValue(false);
  });

  it("rejects open-redirect absolute URLs and arbitrary keys with 400", async () => {
    const redirectAttempt = await GET(
      makeGetReq(
        "http://localhost/api/s3/image?key=https%3A%2F%2Fexample.com%2F",
      ),
    );
    expect(redirectAttempt.status).toBe(400);

    const arbitraryKey = await GET(
      makeGetReq(
        "http://localhost/api/s3/image?key=totally/not/a/real/key.jpg",
      ),
    );
    expect(arbitraryKey.status).toBe(400);

    const traversalKey = await GET(
      makeGetReq(
        "http://localhost/api/s3/image?key=uploads/causes/u1/%2e%2e/kyc/u2/id.jpg",
      ),
    );
    expect(traversalKey.status).toBe(400);

    const doubleEncodedTraversal = await GET(
      makeGetReq(
        "http://localhost/api/s3/image?key=uploads/causes/u1/%252e%252e/kyc/u2/id.jpg",
      ),
    );
    expect(doubleEncodedTraversal.status).toBe(400);

    const backslashKey = await GET(
      makeGetReq(
        "http://localhost/api/s3/image?key=uploads/causes/u1/images/a%5Cb.jpg",
      ),
    );
    expect(backslashKey.status).toBe(400);
    expect(mockGeneratePresignedGetUrl).not.toHaveBeenCalled();
  });

  it("allows public media paths (causes images/documents, org logos, emails) unauthenticated", async () => {
    for (const key of [
      "uploads/causes/u1/c1/images/cover.jpg",
      "uploads/causes/u1/c1/documents/receipt.pdf",
      "uploads/organizations/u1/images/logo.png",
      "uploads/emails/admin1/images/banner.png",
    ]) {
      const res = await GET(
        makeGetReq(
          `http://localhost/api/s3/image?key=${encodeURIComponent(key)}`,
        ),
      );
      expect(res.status).toBe(307);
    }
  });

  it("rejects unauthenticated or non-owner access to KYC documents and org verification docs", async () => {
    const kycKey = "uploads/kyc/owner-1/documents/passport.jpg";
    const orgDocKey = "uploads/organizations/owner-1/documents/cac.pdf";

    for (const key of [kycKey, orgDocKey]) {
      mockGetSessionUser.mockResolvedValueOnce(null);
      const unauth = await GET(
        makeGetReq(
          `http://localhost/api/s3/image?key=${encodeURIComponent(key)}`,
        ),
      );
      expect(unauth.status).toBe(401);

      mockGetSessionUser.mockResolvedValueOnce({
        id: "other-user",
        email: "other@example.com",
        name: "Other",
      });
      mockIsManager.mockResolvedValueOnce(false);
      const forbidden = await GET(
        makeGetReq(
          `http://localhost/api/s3/image?key=${encodeURIComponent(key)}&presentation=clean-v3`,
        ),
      );
      expect(forbidden.status).toBe(403);
    }
    expect(mockGeneratePresignedGetUrl).not.toHaveBeenCalled();
  });

  it("allows owner and admin/manager to read private documents with private, no-store cache headers", async () => {
    const kycKey = "uploads/kyc/owner-1/documents/passport.jpg";

    mockGetSessionUser.mockResolvedValueOnce({
      id: "owner-1",
      email: "owner@example.com",
      name: "Owner",
    });
    const ownerRes = await GET(
      makeGetReq(
        `http://localhost/api/s3/image?key=${encodeURIComponent(kycKey)}`,
      ),
    );
    expect(ownerRes.status).toBe(307);
    expect((ownerRes as any).headers["Cache-Control"]).toBe(
      "private, no-store",
    );

    mockGetSessionUser.mockResolvedValueOnce({
      id: "admin-1",
      email: "admin@example.com",
      name: "Admin",
    });
    mockIsManager.mockResolvedValueOnce(true);
    const adminRes = await GET(
      makeGetReq(
        `http://localhost/api/s3/image?key=${encodeURIComponent(kycKey)}`,
      ),
    );
    expect(adminRes.status).toBe(307);
    expect((adminRes as any).headers["Cache-Control"]).toBe(
      "private, no-store",
    );
  });
});
