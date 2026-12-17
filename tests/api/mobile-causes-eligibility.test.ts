/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { GET } from "@/app/api/mobile/causes/eligibility/route";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { getLatestKycStatus } from "@/lib/auth/require-kyc";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import {
  hasBankDetailsCore,
  isProfileCompleteCore,
} from "@/lib/users/profile-core";

jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));
jest.mock("@/lib/users/profile-core", () => ({
  hasBankDetailsCore: jest.fn(),
  isProfileCompleteCore: jest.fn(),
}));
jest.mock("@/lib/organizations/verification-gate", () => ({
  getOrganizationGate: jest.fn(),
}));
jest.mock("@/lib/auth/require-kyc", () => {
  const actual = jest.requireActual("@/lib/auth/require-kyc");
  return {
    ...actual,
    getLatestKycStatus: jest.fn(),
  };
});
jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn().mockResolvedValue(null),
}));

const authMock = authenticateMobileRequest as jest.Mock;
const hasBankMock = hasBankDetailsCore as jest.Mock;
const profileCompleteMock = isProfileCompleteCore as jest.Mock;
const orgGateMock = getOrganizationGate as jest.Mock;
const latestKycMock = getLatestKycStatus as jest.Mock;

describe("GET /api/mobile/causes/eligibility", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns eligibility for a Bearer-authenticated mobile user without NextAuth cookies", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    hasBankMock.mockResolvedValue(true);
    profileCompleteMock.mockResolvedValue({
      isComplete: true,
      missingFields: [],
    });
    orgGateMock.mockResolvedValue({ isOrganization: false, block: null });
    latestKycMock.mockResolvedValue("approved");

    const req = new NextRequest(
      "http://localhost/api/mobile/causes/eligibility",
      {
        headers: { authorization: "Bearer mobile-jwt" },
      },
    );

    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data).toEqual({
      canCreate: true,
      verificationMessage: null,
      hasBankDetails: true,
      isProfileComplete: true,
      isKycVerified: true,
      missingFields: [],
    });
    expect(hasBankMock).toHaveBeenCalledWith("user-1");
    expect(profileCompleteMock).toHaveBeenCalledWith("user-1");
    expect(latestKycMock).toHaveBeenCalledWith("user-1");
  });

  it("blocks individual users whose KYC is not approved", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    hasBankMock.mockResolvedValue(true);
    profileCompleteMock.mockResolvedValue({
      isComplete: true,
      missingFields: [],
    });
    orgGateMock.mockResolvedValue({ isOrganization: false, block: null });
    latestKycMock.mockResolvedValue("pending");

    const req = new NextRequest(
      "http://localhost/api/mobile/causes/eligibility",
      {
        headers: { authorization: "Bearer mobile-jwt" },
      },
    );

    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data).toEqual({
      canCreate: false,
      verificationMessage: "Your identity verification is still under review.",
      hasBankDetails: true,
      isProfileComplete: true,
      isKycVerified: false,
      missingFields: [],
    });
  });
});
