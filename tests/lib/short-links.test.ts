jest.mock("@/lib/prisma", () => ({
  prisma: {
    short_urls: { findUnique: jest.fn(), update: jest.fn() },
    cause: { findUnique: jest.fn() },
    petitions: { findUnique: jest.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { openShortLink } from "@/lib/short-links";

const findLink = prisma.short_urls.findUnique as jest.Mock;
const countClick = prisma.short_urls.update as jest.Mock;
const findCause = prisma.cause.findUnique as jest.Mock;
const findPetition = prisma.petitions.findUnique as jest.Mock;

const id = "7f00a7db-bbec-4aa1-aa3b-f3d0868ed0ab";

describe("openShortLink", () => {
  beforeEach(() => jest.clearAllMocks());

  it("ignores a stored URL that points off-site", async () => {
    findLink.mockResolvedValue({
      entity_id: id,
      entity_type: "cause",
      original_url: "https://www.refreeg.com//example.org/x",
    });
    findCause.mockResolvedValue({ id, slug: null });

    expect(await openShortLink("abc123")).toBe(`/campaigns/${id}`);
    expect(countClick).toHaveBeenCalledTimes(1);
  });

  it("opens a petition link", async () => {
    findLink.mockResolvedValue({ entity_id: id, entity_type: "petition" });
    findPetition.mockResolvedValue({ id });

    expect(await openShortLink("abc123")).toBe(`/petitions/${id}`);
  });

  it.each([
    ["the code is unknown", null],
    ["the type is unknown", { entity_id: id, entity_type: "other" }],
    ["the page is gone", { entity_id: id, entity_type: "cause" }],
  ])("returns null when %s", async (_label, link) => {
    findLink.mockResolvedValue(link);
    findCause.mockResolvedValue(null);

    expect(await openShortLink("abc123")).toBeNull();
    expect(countClick).not.toHaveBeenCalled();
  });
});
