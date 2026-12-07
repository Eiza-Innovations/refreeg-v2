import {
  causeToDiscoverItem,
  petitionToDiscoverItem,
} from "@/lib/causes/discover-helpers";
import type { Cause, Petition } from "@/types";

describe("discover item slugs", () => {
  it("carries a campaign's slug", () => {
    const cause = { id: "c1", slug: "clean-water", goal: 1, raised: 0 };
    expect(causeToDiscoverItem(cause as unknown as Cause).slug).toBe(
      "clean-water",
    );
  });

  it("uses null when a campaign has no slug", () => {
    const cause = { id: "c1", slug: null, goal: 1, raised: 0 };
    expect(causeToDiscoverItem(cause as unknown as Cause).slug).toBeNull();
    const noKey = { id: "c2", goal: 1, raised: 0 };
    expect(causeToDiscoverItem(noKey as unknown as Cause).slug).toBeNull();
  });

  it("never gives a petition a slug", () => {
    const petition = { id: "p1", goal: 1, raised: 0 };
    expect(
      petitionToDiscoverItem(petition as unknown as Petition).slug,
    ).toBeNull();
  });
});
