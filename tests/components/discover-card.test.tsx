import { render, screen } from "@testing-library/react";
import { DiscoverCard } from "@/components/discover/discover-card";
import type { DiscoverItem } from "@/types/discover-types";

jest.mock("@/components/saved/BookmarkButton", () => ({
  BookmarkButton: () => null,
}));
jest.mock("@/components/petitions/PetitionCard", () => ({
  PetitionCard: () => null,
}));

const UUID = "550e8400-e29b-41d4-a716-446655440000";

const campaign = (overrides: Partial<DiscoverItem> = {}): DiscoverItem => ({
  type: "campaign",
  id: UUID,
  slug: "clean-water-drive",
  title: "Clean Water Drive",
  image: null,
  orgName: "Hope Initiative",
  verified: false,
  raised: 500,
  goal: 1000,
  percent: 50,
  daysLeft: 20,
  urgent: false,
  location: null,
  paused: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  giftCount: 3,
  ...overrides,
});

const renderCard = (item: DiscoverItem, view: "grid" | "list") =>
  render(
    <DiscoverCard
      item={item}
      view={view}
      onGiveClick={jest.fn()}
      onPledgeClick={jest.fn()}
    />,
  );

describe.each(["grid", "list"] as const)("DiscoverCard (%s)", (view) => {
  it("links a campaign with a slug to its slug URL", () => {
    renderCard(campaign(), view);
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/campaigns/clean-water-drive",
    );
  });

  it("falls back to the id when the campaign has no slug", () => {
    renderCard(campaign({ slug: null }), view);
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      `/campaigns/${UUID}`,
    );
  });
});

it("links a petition to its petition page in list view", () => {
  renderCard(campaign({ type: "petition", slug: null }), "list");
  expect(screen.getByRole("link").getAttribute("href")).toBe(
    `/petitions/${UUID}`,
  );
});
