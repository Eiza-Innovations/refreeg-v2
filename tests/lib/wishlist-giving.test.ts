jest.mock("@/lib/prisma", () => ({
  prisma: {
    wishlist_items: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    wishlist_contributions: {
      aggregate: jest.fn(),
      groupBy: jest.fn().mockResolvedValue([]),
    },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  assertWishlistAcceptingGifts,
  WishlistOwnerSnapshot,
} from "@/lib/wishlist/giving";
import { WISHLIST_KYC_THRESHOLD_NAIRA } from "@/lib/schemas/wishlist.schema";

const verifiedOwner: WishlistOwnerSnapshot = {
  id: "owner-1",
  fullName: "Nomso Okeke",
  username: "nomso",
  email: "nomso@example.com",
  subAccountCode: "ACCT_paystack_1",
  flutterwaveSubAccountId: null,
  accountNumber: "1234567890",
  bankName: "Access Bank",
};

const unverifiedOwner = { ...verifiedOwner, subAccountCode: null };

function itemRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "item-9",
    name: "Study desk",
    price: 80000,
    contributed: 52400,
    funded_at: null,
    wishlist: { status: "active", user: verifiedOwner },
    ...overrides,
  };
}

describe("assertWishlistAcceptingGifts (checkout guards)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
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
      "fully funded",
    );

    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ contributed: 80000 }),
    );
    await expect(assertWishlistAcceptingGifts("item-9", 2500)).rejects.toThrow(
      "fully funded",
    );
  });

  it("hard-refuses a gift that would overshoot the item's goal", async () => {
    // 80000 - 52400 = 27600 remaining; 30000 overshoots.
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    await expect(assertWishlistAcceptingGifts("item-9", 30000)).rejects.toThrow(
      "only needs ₦27,600 more",
    );
  });

  it("lets a gift land exactly on the remaining balance and returns the owner", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    const result = await assertWishlistAcceptingGifts("item-9", 27600);

    expect(result.owner.id).toBe("owner-1");
    expect(result.owner.subAccountCode).toBe("ACCT_paystack_1");
    // A verified owner never needs the unverified-collection aggregate.
    expect(prisma.wishlist_contributions.groupBy).not.toHaveBeenCalled();
  });

  it("caps an unverified owner's collections at the KYC threshold", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );
    (prisma.wishlist_contributions.groupBy as jest.Mock).mockResolvedValue([
      {
        parent_reference: null,
        _sum: { amount: WISHLIST_KYC_THRESHOLD_NAIRA - 2000 },
      },
    ]);

    // 498,000 collected + 3,000 gift crosses the ₦500k ceiling.
    await expect(assertWishlistAcceptingGifts("item-9", 3000)).rejects.toThrow(
      "₦500,000 collection cap",
    );
  });

  it("lets the gift that stops exactly at the ceiling through", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );
    (prisma.wishlist_contributions.groupBy as jest.Mock).mockResolvedValue([
      {
        parent_reference: null,
        _sum: { amount: WISHLIST_KYC_THRESHOLD_NAIRA - 5000 },
      },
    ]);

    const result = await assertWishlistAcceptingGifts("item-9", 5000);

    expect(result.owner.subAccountCode).toBeNull();
  });

  it("counts each split charge once and includes wishlist-held credit", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );

    await assertWishlistAcceptingGifts("item-9", 2500);

    expect(prisma.wishlist_contributions.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ["parent_reference"],
        _sum: { amount: true },
        where: {
          OR: [
            { item: { wishlist: { user_id: "owner-1" } } },
            { wishlist: { user_id: "owner-1" } },
          ],
        },
      }),
    );
  });

  it("sums the per-charge groups, not the raw rows", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );
    // One split charge recorded as two parts must read as ONE ₦8,000 charge,
    // so the ₦8,000 group sums once and the legacy row adds its own ₦490,000.
    (prisma.wishlist_contributions.groupBy as jest.Mock).mockResolvedValue([
      { parent_reference: "ref_1", _sum: { amount: 8000 } },
      { parent_reference: null, _sum: { amount: 490000 } },
    ]);

    // 498,000 collected + 3,000 gift crosses the ₦500k ceiling.
    await expect(assertWishlistAcceptingGifts("item-9", 3000)).rejects.toThrow(
      "₦500,000 collection cap",
    );
  });
});

describe("assertWishlistAcceptingGifts (overflow quotes)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([]);
  });

  it("proposes a split when the item needs less than the gift and other items can absorb it", async () => {
    // Target needs ₦27,600; the giver offers ₦30,000; a sibling needs ₦2,400.
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        name: "Study desk",
        price: 80000,
        contributed: 52400,
        wishlist_id: "w-1",
      },
      {
        id: "item-2",
        name: "Generator",
        price: 2400,
        contributed: 0,
        wishlist_id: "w-1",
      },
    ]);

    const result = await assertWishlistAcceptingGifts("item-9", 30000, {
      allowOverflowQuote: true,
    });

    expect(result.owner.id).toBe("owner-1");
    expect(result.overflowQuote).toEqual({
      parts: [
        { itemId: "item-9", itemName: "Study desk", amount: 27600 },
        { itemId: "item-2", itemName: "Generator", amount: 2400 },
      ],
      residue: 0,
      capacity: 30000,
    });
  });

  it("still refuses an overshoot without the overflow option", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    await expect(assertWishlistAcceptingGifts("item-9", 30000)).rejects.toThrow(
      "only needs ₦27,600 more",
    );
  });

  it("refuses with the wishlist's total room when nothing can absorb the excess", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );
    // No other open items: capacity is the target's own ₦27,600.
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        name: "Study desk",
        price: 80000,
        contributed: 52400,
        wishlist_id: "w-1",
      },
    ]);

    await expect(
      assertWishlistAcceptingGifts("item-9", 30000, {
        allowOverflowQuote: true,
      }),
    ).rejects.toThrow("can only take ₦27,600 more in total");
  });

  it("routes a fully funded item's whole gift to other open items", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ contributed: 80000 }),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        name: "Study desk",
        price: 80000,
        contributed: 80000,
        wishlist_id: "w-1",
      },
      {
        id: "item-2",
        name: "Generator",
        price: 2400,
        contributed: 0,
        wishlist_id: "w-1",
      },
      {
        id: "item-3",
        name: "Chairs",
        price: 5000,
        contributed: 3000,
        wishlist_id: "w-1",
      },
    ]);

    const result = await assertWishlistAcceptingGifts("item-9", 4400, {
      allowOverflowQuote: true,
    });

    // Nearest-to-fully-funded first: Chairs (₦2,000 left), then Generator.
    expect(result.overflowQuote).toEqual({
      parts: [
        { itemId: "item-3", itemName: "Chairs", amount: 2000 },
        { itemId: "item-2", itemName: "Generator", amount: 2400 },
      ],
      residue: 0,
      capacity: 4400,
    });
  });

  it("keeps the plain refusal for a funded wishlist with nothing open", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ contributed: 80000 }),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        name: "Study desk",
        price: 80000,
        contributed: 80000,
        wishlist_id: "w-1",
      },
    ]);

    await expect(
      assertWishlistAcceptingGifts("item-9", 5000, {
        allowOverflowQuote: true,
      }),
    ).rejects.toThrow("already fully funded");
  });
});
