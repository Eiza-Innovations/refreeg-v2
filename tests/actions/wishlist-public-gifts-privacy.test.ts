/** @jest-environment node */

import { listWishlistGiftsByUsername } from "@/actions/wishlists/wishlist-giver-actions";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    wishlist_contributions: { findMany: jest.fn() },
  },
}));
jest.mock("@/lib/wishlist/giving", () => ({
  wishlistGiftDonorFilter: (userId: string) => ({
    status: "completed",
    user_id: userId,
  }),
}));
jest.mock("@/lib/wishlist/payout", () => ({ wishlistSharePath: jest.fn() }));
jest.mock("@/lib/wishlist/mappers", () => ({ toIso: jest.fn() }));
jest.mock("@/actions/wishlists/_shared", () => ({
  publicUserSelect: {},
  buildGiftEntryFromContributionRow: (row: {
    id: string;
    isAnonymous: boolean;
  }) => row,
}));

it("omits anonymous gifts from a public profile, including gifts hidden by the account preference", async () => {
  (prisma.user.findUnique as jest.Mock).mockResolvedValue({
    id: "user-1",
    email: "giver@example.com",
  });
  (prisma.wishlist_contributions.findMany as jest.Mock).mockResolvedValue([
    { id: "named", isAnonymous: false },
    { id: "hidden-by-preference", isAnonymous: true },
  ]);

  expect(await listWishlistGiftsByUsername("giver")).toEqual([
    { id: "named", isAnonymous: false },
  ]);
  expect(prisma.wishlist_contributions.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { status: "completed", user_id: "user-1", is_anonymous: false },
    }),
  );
});
