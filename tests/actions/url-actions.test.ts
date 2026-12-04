jest.mock("@/lib/prisma", () => ({
  prisma: {
    short_urls: { findFirst: jest.fn(), create: jest.fn() },
    cause: { findUnique: jest.fn() },
    petitions: { findUnique: jest.fn() },
  },
}));
jest.mock("@/lib/auth/session-user", () => ({ getSessionUser: jest.fn() }));
jest.mock("@/lib/utils", () => ({
  getBaseURL: jest.fn(() => "https://apps.refreeg.com"),
}));

import { createShortUrl } from "@/actions/users/url-actions";
import { getSessionUser } from "@/lib/auth/session-user";
import { prisma } from "@/lib/prisma";

const findLink = prisma.short_urls.findFirst as jest.Mock;
const createLink = prisma.short_urls.create as jest.Mock;
const findCause = prisma.cause.findUnique as jest.Mock;
const findPetition = prisma.petitions.findUnique as jest.Mock;
const sessionUser = getSessionUser as jest.Mock;

const id = "7f00a7db-bbec-4aa1-aa3b-f3d0868ed0ab";

describe("createShortUrl", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionUser.mockResolvedValue({ id: "user-1" });
    findLink.mockResolvedValue(null);
  });

  it("refuses a visitor who is not signed in", async () => {
    sessionUser.mockResolvedValue(null);

    expect(await createShortUrl(id, "cause")).toEqual({
      success: false,
      error: "You need to be signed in.",
    });
    expect(findLink).not.toHaveBeenCalled();
    expect(createLink).not.toHaveBeenCalled();
  });

  it.each([
    ["not-a-uuid", "cause"],
    [id, "wishlist"],
  ])("rejects id %s with type %s", async (entityId, entityType) => {
    const result = await createShortUrl(entityId, entityType as "cause");

    expect(result.success).toBe(false);
    expect(createLink).not.toHaveBeenCalled();
  });

  it("returns the existing link", async () => {
    findLink.mockResolvedValue({ short_code: "abc123" });

    expect(await createShortUrl(id, "cause")).toEqual({
      success: true,
      shortUrl: "https://apps.refreeg.com/s/abc123",
    });
    expect(createLink).not.toHaveBeenCalled();
  });

  it("does not create a link for a missing page", async () => {
    findPetition.mockResolvedValue(null);

    const result = await createShortUrl(id, "petition");

    expect(result.success).toBe(false);
    expect(createLink).not.toHaveBeenCalled();
  });

  it("builds the destination on the server", async () => {
    findCause.mockResolvedValue({ id, slug: "kidney-transplant" });

    const result = await createShortUrl(id, "cause");

    const { data } = createLink.mock.calls[0][0];
    expect(data.original_url).toBe(
      "https://apps.refreeg.com/campaigns/kidney-transplant",
    );
    expect(data.short_code).toMatch(/^[\w-]{8}$/);
    expect(result).toEqual({
      success: true,
      shortUrl: `https://apps.refreeg.com/s/${data.short_code}`,
    });
  });
});
