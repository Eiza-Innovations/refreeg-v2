/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    campaign_follows: { upsert: jest.fn() },
  },
}));
jest.mock("@/actions/users/auth-actions", () => ({
  getCurrentUser: jest.fn(),
}));

import { followCampaign } from "@/actions/causes/cause-engagement-actions";
import { getCurrentUser } from "@/actions/users/auth-actions";
import { prisma } from "@/lib/prisma";

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const mockUser = getCurrentUser as jest.Mock;
const db = prisma as unknown as {
  user: { findUnique: jest.Mock };
  campaign_follows: { upsert: jest.Mock };
};

describe("followCampaign", () => {
  beforeEach(() => jest.clearAllMocks());

  it("rejects an id that is not a uuid before any lookup", async () => {
    const result = await followCampaign("nope");
    expect(result).toEqual({ data: null, error: "Invalid campaign." });
    expect(mockUser).not.toHaveBeenCalled();
  });

  it("asks anonymous visitors to sign in", async () => {
    mockUser.mockResolvedValue(null);
    expect(await followCampaign(VALID_UUID)).toEqual({
      data: null,
      error: "unauthenticated",
    });
  });

  it("follows with the signed-in user's own email", async () => {
    mockUser.mockResolvedValue({ id: "u1" });
    db.user.findUnique.mockResolvedValue({ email: "a@b.co" });
    db.campaign_follows.upsert.mockResolvedValue({ id: "f1" });

    const result = await followCampaign(VALID_UUID);
    expect(result).toEqual({ data: { id: "f1" }, error: null });
    expect(db.campaign_follows.upsert.mock.calls[0][0].create).toEqual({
      cause_id: VALID_UUID,
      user_id: "u1",
      email: "a@b.co",
    });
  });
});
