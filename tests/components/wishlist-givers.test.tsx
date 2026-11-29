import { render, screen } from "@testing-library/react";
import { WishlistGivers } from "@/components/wishlist/wishlist-givers";
import type { WishlistContributor } from "@/types";

const contributors = [
  {
    id: "g-1",
    name: "Adaeze",
    amount: 5000,
    isAnonymous: false,
    itemName: "A new study desk",
    message: null,
    createdAt: "2026-11-25T09:30:00.000Z",
  } as unknown as WishlistContributor,
];

describe("WishlistGivers label", () => {
  it("addresses the owner directly on their own wishlist", () => {
    render(<WishlistGivers contributors={contributors} isOwner />);

    expect(screen.getByText("Your givers")).toBeInTheDocument();
    expect(screen.queryByText("Givers")).toBeNull();
  });

  it("shows a neutral label to everyone else", () => {
    render(<WishlistGivers contributors={contributors} />);

    expect(screen.getByText("Givers")).toBeInTheDocument();
    expect(screen.queryByText("Your givers")).toBeNull();
  });
});
