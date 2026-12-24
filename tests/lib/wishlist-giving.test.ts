jest.mock("@/lib/prisma", () => ({
  prisma: {
    wishlist_items: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    wishlist_contributions: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
    },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  assertWishlistAcceptingGifts,
  UNVERIFIED_WISHLIST_CAP,
  wishlistGiftDonorFilter,
} from "@/lib/wishlist/giving";
import type { WishlistOwnerSnapshot } from "@/types/wishlist-types";

const verifiedOwner: WishlistOwnerSnapshot = {
  id: "owner-1",
  fullName: "Nomso Okeke",
  username: "nomso",
  email: "nomso@example.com",
  subAccountCode: "ACCT_paystack_1",
  flutterwaveSubAccountId: null,
  accountNumber: "1234567890",
  bankName: "Access Bank",
  payoutCountry: null,
};

const unverifiedOwner = { ...verifiedOwner, subAccountCode: null };

function itemRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "item-9",
    name: "Study desk",
    price: 80000,
    contributed: 52400,
    funded_at: null,
    wishlist_id: "w-1",
    wishlist: { status: "active", user: verifiedOwner },
    ...overrides,
  };
}

describe("assertWishlistAcceptingGifts (checkout guards)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.wishlist_contributions.aggregate as jest.Mock).mockResolvedValue({
      _sum: { amount: 0 },
    });
  });

  it("refuses an item that no longer exists", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(assertWishlistAcceptingGifts("item-9", 2500)).rejects.toThrow(
      "no longer listed",
    );
  });

  it("refuses an archived wishlist", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "archived", user: verifiedOwner } }),
    );

    await expect(assertWishlistAcceptingGifts("item-9", 2500)).rejects.toThrow(
      "archived",
    );
  });

  it("refuses a funded item, whether stamped or just at goal", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ funded_at: new Date() }),
    );
    await expect(assertWishlistAcceptingGifts("item-9", 2500)).rejects.toThrow(
      "This item is fully funded, kindly pick another",
    );

    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ contributed: 80000 }),
    );
    await expect(assertWishlistAcceptingGifts("item-9", 2500)).rejects.toThrow(
      "This item is fully funded, kindly pick another",
    );
  });

  it("refuses a funded item even when other open items exist on the wishlist", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ contributed: 80000 }),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      { id: "item-2", price: 5000, contributed: 0 },
    ]);

    await expect(assertWishlistAcceptingGifts("item-9", 4400)).rejects.toThrow(
      "This item is fully funded, kindly pick another",
    );
  });

  it("hard-refuses a gift that would overshoot the item's goal when no other items have room", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    await expect(assertWishlistAcceptingGifts("item-9", 30000)).rejects.toThrow(
      "Only ₦27,600 can be given to this item.",
    );
  });

  it("allows an overshoot when other open items on the wishlist can absorb the excess", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      { id: "item-9", price: 80000, contributed: 52400 },
      { id: "item-2", price: 5000, contributed: 0 },
    ]);

    const result = await assertWishlistAcceptingGifts("item-9", 30000);

    expect(result.owner.id).toBe("owner-1");
    expect(result.remaining).toBe(27600);
    expect(result.otherRemaining).toBe(5000);
  });

  it("refuses with combined capacity message when gift exceeds target plus sibling items", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      { id: "item-9", price: 80000, contributed: 52400 },
      { id: "item-2", price: 2400, contributed: 0 },
    ]);

    await expect(assertWishlistAcceptingGifts("item-9", 35000)).rejects.toThrow(
      "This item only needs ₦27,600 more; the rest can go to other items, but ₦35,000 is more than this wishlist can take right now.",
    );
  });

  it("lets a gift land exactly on the remaining balance and returns the owner", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    const result = await assertWishlistAcceptingGifts("item-9", 27600);

    expect(result.owner.id).toBe("owner-1");
    expect(result.owner.subAccountCode).toBe("ACCT_paystack_1");
    expect(result.remaining).toBe(27600);
    expect(result.otherRemaining).toBe(0);

    expect(prisma.wishlist_contributions.aggregate).not.toHaveBeenCalled();
  });

  it("loads where the owner is paid, so checkout can route foreign owners", async () => {
    const findItem = prisma.wishlist_items.findUnique as jest.Mock;
    findItem.mockResolvedValue(itemRow());
    await assertWishlistAcceptingGifts("item-9", 2500);
    const owner = findItem.mock.calls[0][0].select.wishlist.select.user;
    expect(owner.select.payoutCountry).toBe(true);
  });

  it("caps an unverified owner's collections at the KYC threshold", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );
    (prisma.wishlist_contributions.aggregate as jest.Mock).mockResolvedValue({
      _sum: { amount: UNVERIFIED_WISHLIST_CAP - 2000 },
    });

    await expect(assertWishlistAcceptingGifts("item-9", 3000)).rejects.toThrow(
      "₦500,000 collection cap",
    );
  });

  it("lets the gift that stops exactly at the ceiling through", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );
    (prisma.wishlist_contributions.aggregate as jest.Mock).mockResolvedValue({
      _sum: { amount: UNVERIFIED_WISHLIST_CAP - 5000 },
    });

    const result = await assertWishlistAcceptingGifts("item-9", 5000);

    expect(result.owner.subAccountCode).toBeNull();
  });

  it("queries completed contributions across the owner's wishlists for unverified owners", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );

    await assertWishlistAcceptingGifts("item-9", 2500);

    expect(prisma.wishlist_contributions.aggregate).toHaveBeenCalledWith({
      _sum: { amount: true },
      where: {
        status: "completed",
        item: { wishlist: { user_id: "owner-1" } },
      },
    });
  });
});

describe("wishlistGiftDonorFilter", () => {
  it("never associates a guest receipt email with a registered donor", () => {
    expect(wishlistGiftDonorFilter("account-1", "guest@example.com")).toEqual({
      status: "completed",
      user_id: "account-1",
    });
  });
});
