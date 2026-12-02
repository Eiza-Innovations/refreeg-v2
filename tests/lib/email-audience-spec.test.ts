/**
 * @jest-environment node
 */
import {
  customizationCount,
  defaultAudienceSpec,
  describeAudience,
} from "@/lib/email/audience-spec";
import { spec } from "../helpers/audience";

describe("describeAudience", () => {
  it("names a plain audience by its label", () => {
    expect(describeAudience(spec({ base: "donors" }))).toBe("Donors");
    expect(describeAudience(defaultAudienceSpec())).toBe("All users");
  });

  it("describes a hand-picked list by its addresses, singular or plural", () => {
    expect(
      describeAudience(
        spec({ base: "specific_people", includeEmails: ["a@b.com"] }),
      ),
    ).toBe("a list of 1 address");
    expect(
      describeAudience(
        spec({
          base: "specific_people",
          includeEmails: Array.from({ length: 10 }, (_, i) => `u${i}@x.com`),
          filters: { location: "Lagos" },
        }),
      ),
    ).toBe("a list of 10 addresses in Lagos");
  });

  it("adds each filter in reading order", () => {
    expect(
      describeAudience(
        spec({
          base: "donors",
          filters: {
            location: "Lagos",
            joinedFrom: "2026-01-01",
            lastDonatedWithinDays: 30,
            minDonationCount: 2,
            hasActiveCampaign: false,
            kyc: "approved",
          },
        }),
      ),
    ).toBe(
      "Donors in Lagos who joined from 1 Jan 2026 who gave in the last 30 days with 2+ donations without a live campaign who are identity verified",
    );
  });

  it("handles both date ends and each side alone", () => {
    expect(
      describeAudience(
        spec({ filters: { joinedFrom: "2026-01-01", joinedTo: "2026-02-01" } }),
      ),
    ).toContain("between 1 Jan 2026 and 1 Feb 2026");
    expect(
      describeAudience(spec({ filters: { joinedTo: "2026-02-01" } })),
    ).toContain("up to 1 Feb 2026");
  });

  it("says what is left out, with plural-aware address counts", () => {
    expect(
      describeAudience(
        spec({
          excludeGroups: ["campaign_owners"],
          excludeEmails: ["a@b.com"],
        }),
      ),
    ).toBe("All users, leaving out Campaign owners and 1 chosen address");
    expect(
      describeAudience(spec({ excludeEmails: ["a@b.com", "c@d.com"] })),
    ).toBe("All users, leaving out 2 chosen addresses");
  });
});

describe("customizationCount", () => {
  it("counts filters, excluded groups, and one for any excluded addresses", () => {
    expect(customizationCount(spec())).toBe(0);
    expect(
      customizationCount(
        spec({
          filters: { location: "Lagos", hasWishlist: true },
          excludeGroups: ["donors", "organisations"],
          excludeEmails: ["a@b.com", "c@d.com"],
        }),
      ),
    ).toBe(5);
  });
});
