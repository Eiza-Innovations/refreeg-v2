/**
 * @jest-environment node
 */
import {
  audienceSpecSchema,
  savedAudienceSchema,
} from "@/lib/schemas/email-audience.schema";
import { spec } from "../helpers/audience";

const errors = (input: unknown) => {
  const result = audienceSpecSchema.safeParse(input);
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((issue) => [
          issue.path.join("."),
          issue.message,
        ]),
      );
};

describe("audienceSpecSchema", () => {
  it("accepts a plain audience and a fully narrowed one", () => {
    expect(audienceSpecSchema.safeParse(spec()).success).toBe(true);
    expect(
      audienceSpecSchema.safeParse(
        spec({
          base: "donors",
          filters: {
            location: "Lagos",
            joinedFrom: "2026-01-01",
            joinedTo: "2026-06-30",
            lastDonatedWithinDays: 30,
            minTotalDonated: 50000,
            minDonationCount: 2,
            hasActiveCampaign: true,
            startedPetition: false,
            signedPetition: true,
            hasWishlist: true,
            gaveToWishlist: false,
            kyc: "approved",
          },
          excludeGroups: ["campaign_owners"],
          excludeEmails: ["a@b.com"],
        }),
      ).success,
    ).toBe(true);
  });

  it("rejects an unknown base group", () => {
    expect(errors({ ...spec(), base: "everyone" })["base"]).toBe(
      "Choose who gets this",
    );
  });

  it.each([
    ["a bad date", { joinedFrom: "tomorrow" }, "filters.joinedFrom"],
    [
      "an end before the start",
      { joinedFrom: "2026-05-01", joinedTo: "2026-01-01" },
      "filters.joinedTo",
    ],
    [
      "zero days",
      { lastDonatedWithinDays: 0 },
      "filters.lastDonatedWithinDays",
    ],
    ["a negative amount", { minTotalDonated: -5 }, "filters.minTotalDonated"],
    [
      "a fractional count",
      { minDonationCount: 1.5 },
      "filters.minDonationCount",
    ],
    ["an unknown identity status", { kyc: "maybe" }, "filters.kyc"],
    ["an over-long location", { location: "x".repeat(81) }, "filters.location"],
  ])("rejects %s", (_name, filters, path) => {
    expect(errors({ ...spec(), filters })[path]).toBeDefined();
  });

  it("will not leave out everyone or the group you start from", () => {
    expect(
      errors(spec({ base: "donors", excludeGroups: ["all_users"] }))[
        "excludeGroups"
      ],
    ).toMatch(/nobody/);
    expect(
      errors(spec({ base: "donors", excludeGroups: ["donors"] }))[
        "excludeGroups"
      ],
    ).toMatch(/started with/);
  });

  it("lowercases excluded addresses and refuses invalid or too many", () => {
    const parsed = audienceSpecSchema.parse(
      spec({ excludeEmails: ["A@B.com"] }),
    );
    expect(parsed.excludeEmails).toEqual(["a@b.com"]);
    expect(
      errors(spec({ excludeEmails: ["not-an-email"] }))["excludeEmails.0"],
    ).toBe("Enter valid email addresses");
    const many = Array.from({ length: 501 }, (_, i) => `u${i}@x.com`);
    expect(errors(spec({ excludeEmails: many }))["excludeEmails"]).toMatch(
      /at most/,
    );
  });
});

describe("specific people", () => {
  const people = (over: Parameters<typeof spec>[0] = {}) =>
    spec({ base: "specific_people", includeEmails: ["a@b.com"], ...over });

  it("accepts one address or many, lowercased", () => {
    expect(audienceSpecSchema.safeParse(people()).success).toBe(true);
    const many = Array.from({ length: 10 }, (_, i) => `U${i}@X.com`);
    expect(
      audienceSpecSchema.parse(people({ includeEmails: many })).includeEmails,
    ).toEqual(many.map((email) => email.toLowerCase()));
  });

  it("needs at least one address", () => {
    expect(errors(people({ includeEmails: [] }))["includeEmails"]).toBe(
      "Add at least one email address",
    );
  });

  it("does not need addresses for any other group", () => {
    expect(audienceSpecSchema.safeParse(spec({ base: "donors" })).success).toBe(
      true,
    );
  });

  it("points at the bad address and caps the list", () => {
    expect(
      errors(people({ includeEmails: ["a@b.com", "nope"] }))["includeEmails.1"],
    ).toBe("Enter valid email addresses");
    const tooMany = Array.from({ length: 501 }, (_, i) => `u${i}@x.com`);
    expect(errors(people({ includeEmails: tooMany }))["includeEmails"]).toMatch(
      /at most 500/,
    );
  });

  it("cannot be left out as a group", () => {
    expect(
      errors(spec({ base: "donors", excludeGroups: ["specific_people"] }))[
        "excludeGroups"
      ],
    ).toMatch(/list of addresses/);
  });

  it("still parses an audience saved before this field existed", () => {
    const { includeEmails: _omit, ...older } = spec({ base: "donors" });
    expect(audienceSpecSchema.parse(older).includeEmails).toEqual([]);
  });
});

describe("savedAudienceSchema", () => {
  it("needs a name, trimmed and not too long", () => {
    expect(
      savedAudienceSchema.safeParse({ name: "  ", spec: spec() }).success,
    ).toBe(false);
    expect(
      savedAudienceSchema.safeParse({ name: "x".repeat(61), spec: spec() })
        .success,
    ).toBe(false);
    expect(
      savedAudienceSchema.parse({ name: "  Lagos  ", spec: spec() }).name,
    ).toBe("Lagos");
  });
});
