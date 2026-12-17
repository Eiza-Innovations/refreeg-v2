/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { GET } from "@/app/api/mobile/profile/route";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { getProfileCore } from "@/lib/users/profile-core";

jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));
jest.mock("@/lib/users/profile-core", () => ({
  getProfileCore: jest.fn(),
  updateProfileCore: jest.fn(),
}));
jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn().mockResolvedValue(null),
}));

const authMock = authenticateMobileRequest as jest.Mock;
const getProfileCoreMock = getProfileCore as jest.Mock;

describe("GET /api/mobile/profile", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("loads the authenticated mobile user's profile without NextAuth cookies", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    getProfileCoreMock.mockResolvedValue({
      id: "user-1",
      name: "Geraldine",
      username: "geraldine",
      bio: "Community builder",
      location: "Abuja, Nigeria",
      causes_count: 4,
    });

    const req = new NextRequest("http://localhost/api/mobile/profile", {
      headers: { authorization: "Bearer mobile-jwt" },
    });

    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.username).toBe("geraldine");
    expect(json.data.bio).toBe("Community builder");
    expect(getProfileCoreMock).toHaveBeenCalledWith("user-1");
  });

  it("returns 404 when profile is missing", async () => {
    authMock.mockResolvedValue({ user: { id: "user-missing" } });
    getProfileCoreMock.mockResolvedValue(null);

    const req = new NextRequest("http://localhost/api/mobile/profile", {
      headers: { authorization: "Bearer mobile-jwt" },
    });

    const res = await GET(req);
    expect(res.status).toBe(404);
  });
});
