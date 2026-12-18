/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/mobile/kyc/route";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { syncDiditSessionForRow } from "@/lib/didit-processing";
import { isOrganizationAccount } from "@/lib/organizations/membership";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/api/rate-limit", () => ({
  enforceRateLimit: jest.fn(() => null),
}));
jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));
jest.mock("@/lib/didit-processing", () => ({
  syncDiditSessionForRow: jest.fn().mockResolvedValue(false),
}));
jest.mock("@/lib/organizations/membership", () => ({
  notOrganizationAccount: {
    OR: [{ accountType: null }, { accountType: { not: "organization" } }],
  },
  ORGANIZATION_KYC_MESSAGE: "Organisations verify with company documents.",
  isOrganizationAccount: jest.fn().mockResolvedValue(false),
}));
jest.mock("@/lib/didit", () => ({
  getDiditApiKey: jest.fn(() => "test-didit-key"),
  parseDiditSessionId: jest.fn((raw: string | null | undefined) =>
    raw ? raw.split(":::")[0] : null,
  ),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    kyc_verifications: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  },
}));

const authMock = authenticateMobileRequest as jest.Mock;
const isOrgMock = isOrganizationAccount as jest.Mock;
const syncDiditMock = syncDiditSessionForRow as jest.Mock;

const USER_ID = "33333333-3333-4333-8333-333333333333";

describe("Mobile KYC API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authMock.mockResolvedValue({
      user: { id: USER_ID, fullName: "Ada Lovelace" },
    });
    isOrgMock.mockResolvedValue(false);
    syncDiditMock.mockResolvedValue(false);
  });

  it("GET /api/mobile/kyc returns verification status using mobile JWT auth without cookies", async () => {
    (prisma.kyc_verifications.findFirst as jest.Mock).mockResolvedValue({
      id: "kyc-1",
      user_id: USER_ID,
      document_type: "didit",
      document_url:
        "sess-1:::https://verification.didit.me/v3/session/sess-1:::tok-1",
      status: "pending",
      created_at: new Date("2026-12-10T00:00:00Z"),
      updated_at: new Date("2026-12-10T00:00:00Z"),
    });

    const req = new NextRequest("http://localhost/api/mobile/kyc", {
      headers: { authorization: "Bearer mobile-jwt" },
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.status).toMatchObject({
      id: "kyc-1",
      status: "pending",
      document_url: "https://verification.didit.me/v3/session/sess-1",
    });
  });

  it("POST /api/mobile/kyc creates a fresh session when stored web session has no session_token", async () => {
    (prisma.kyc_verifications.findFirst as jest.Mock).mockResolvedValue({
      id: "kyc-web",
      user_id: USER_ID,
      document_type: "didit",
      document_url:
        "web-sess:::https://verification.didit.me/v3/session/web-sess",
      status: "in_progress",
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      fullName: "Ada Lovelace",
    });
    (prisma.kyc_verifications.create as jest.Mock).mockResolvedValue({
      id: "kyc-mobile",
    });

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        session_id: "new-sess",
        session_token: "new-sdk-token",
        url: "https://verification.didit.me/v3/session/new-sess",
      }),
    }) as unknown as typeof fetch;

    try {
      const req = new NextRequest("http://localhost/api/mobile/kyc", {
        method: "POST",
        headers: { authorization: "Bearer mobile-jwt" },
      });
      const res = await POST(req);
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.data).toMatchObject({
        session_id: "new-sess",
        session_token: "new-sdk-token",
      });
      expect(prisma.kyc_verifications.updateMany).toHaveBeenCalled();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("POST /api/mobile/kyc rejects organization accounts with 403", async () => {
    isOrgMock.mockResolvedValue(true);

    const req = new NextRequest("http://localhost/api/mobile/kyc", {
      method: "POST",
      headers: { authorization: "Bearer mobile-jwt" },
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toBe("Organisations verify with company documents.");
  });

  it("POST /api/mobile/kyc rejects untrusted callback_url with 400", async () => {
    const req = new NextRequest("http://localhost/api/mobile/kyc", {
      method: "POST",
      headers: {
        authorization: "Bearer mobile-jwt",
        "content-type": "application/json",
      },
      body: JSON.stringify({ callback_url: "https://evil.example.com/steal" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
