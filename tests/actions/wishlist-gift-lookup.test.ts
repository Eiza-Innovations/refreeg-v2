jest.mock("@/lib/prisma", () => ({
  prisma: {
    wishlist_contributions: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/services/mail", () => ({
  sendWishlistContributionEmail: jest.fn(),
  sendWishlistItemFundedEmail: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import { getWishlistGiftByReference } from "@/actions/wishlists/wishlist-actions";

const contributionRow = (overrides: Record<string, unknown> = {}) => ({
  amount: 5000,
  name: "Adaeze",
  is_anonymous: false,
  created_at: new Date("2026-11-25T09:30:00Z"),
  item: {
    name: "A new study desk",
    wishlist: {
      title: "Nomso's Christmas Wishlist",
      slug: "christmas",
      user: { username: "nomso" },
    },
  },
  ...overrides,
});

describe("getWishlistGiftByReference (received-page lookup)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("maps the ledger row to the public-safe confirmation", async () => {
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      contributionRow(),
    );

    const result = await getWishlistGiftByReference("ref_1");

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      itemName: "A new study desk",
      amount: 5000,
      giverName: "Adaeze",
      wishlistTitle: "Nomso's Christmas Wishlist",
      sharePath: "/nomso/w/christmas",
      createdAt: "2026-11-25T09:30:00.000Z",
    });
    // The query matches the bare reference or any split part's parent.
    expect(prisma.wishlist_contributions.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ paystack_reference: "ref_1" }, { parent_reference: "ref_1" }],
        },
      }),
    );
  });

  it("finds a split charge by any part's reference and lists the whole split", async () => {
    // The giver's confirmation screen: part 0 carries the bare reference and
    // all parts share parent_reference.
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      contributionRow({
        amount: 27600,
        parent_reference: "ref_2",
      }),
    );
    (prisma.wishlist_contributions.findMany as jest.Mock).mockResolvedValue([
      { amount: 27600, item: { name: "A new study desk" } },
      { amount: 2400, item: { name: "Generator" } },
    ]);

    const result = await getWishlistGiftByReference("ref_2");

    expect(result.success).toBe(true);
    expect(result.data!.itemName).toBe("A new study desk");
    expect(result.data!.splits).toEqual([
      { itemName: "A new study desk", amount: 27600 },
      { itemName: "Generator", amount: 2400 },
    ]);
    expect(prisma.wishlist_contributions.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ paystack_reference: "ref_2" }, { parent_reference: "ref_2" }],
        },
      }),
    );
  });

  it("looks up an unallocated credit charge through the wishlist itself", async () => {
    // A credit-only charge has no item; the wishlist is read directly.
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue({
      amount: 28000,
      name: "Adaeze",
      is_anonymous: false,
      created_at: new Date("2026-11-29T09:30:00Z"),
      parent_reference: null,
      item: null,
      wishlist: {
        title: "Nomso's Christmas Wishlist",
        slug: "christmas",
        user: { username: "nomso" },
      },
    });

    const result = await getWishlistGiftByReference("ref_3#1");

    expect(result.success).toBe(true);
    expect(result.data!.itemName).toBe("Unallocated gift credit");
    expect(result.data!.wishlistTitle).toBe("Nomso's Christmas Wishlist");
    expect(result.data!.splits).toBeUndefined();
  });

  it("masks anonymous givers exactly like the public page", async () => {
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      contributionRow({ is_anonymous: true, name: null }),
    );

    const result = await getWishlistGiftByReference("ref_1");

    expect(result.data!.giverName).toBe("Anonymous");
  });

  it("falls back to the wishlist landing when the owner has no username", async () => {
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      contributionRow({
        item: {
          name: "A new study desk",
          wishlist: {
            title: "Nomso's Christmas Wishlist",
            slug: "christmas",
            user: { username: null },
          },
        },
      }),
    );

    const result = await getWishlistGiftByReference("ref_1");

    expect(result.data!.sharePath).toBeNull();
  });

  it("fails closed for an unknown reference", async () => {
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      null,
    );

    const result = await getWishlistGiftByReference("ref_missing");

    expect(result.success).toBe(false);
    expect(result.error).toBe("Gift not found");
  });
});
