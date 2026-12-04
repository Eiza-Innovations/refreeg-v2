import { createOrganizationSlug } from "@/lib/organizations/slug";

jest
  .spyOn(crypto, "randomUUID")
  .mockReturnValue("abcdef12-0000-0000-0000-000000000000");

describe("createOrganizationSlug", () => {
  it("strips accents and punctuation and adds a suffix", () => {
    expect(createOrganizationSlug("Fondation Élan & Co.")).toBe(
      "fondation-elan-co-abcdef12",
    );
  });

  it("falls back when the name has no usable characters", () => {
    expect(createOrganizationSlug("!!!")).toBe("organization-abcdef12");
  });
});
