jest.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: jest.fn(),
    wishlist_contributions: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    },
    wishlist_items: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/services/mail", () => ({
  sendWishlistContributionEmail: jest.fn().mockResolvedValue({ success: true }),
  sendWishlistItemFundedEmail: jest.fn().mockResolvedValue({ success: true }),
  sendWishlistGiftReceiptEmail: jest.fn().mockResolvedValue({ success: true }),
}));

jest.mock("@/lib/wishlist/payout", () => ({
  revalidateSharePath: jest.fn(),
  resolveOwnerPayoutState: jest.fn(),
  wishlistSharePath: jest.fn().mockReturnValue("/nomso/w/christmas"),
}));

import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { revalidateSharePath } from "@/lib/wishlist/payout";
import {
  allocateWishlistCredit,
  listWishlistCredits,
} from "@/actions/wishlists/wishlist-actions";

const ownerSession = { user: { id: "owner-1" } };

const creditRow = {
  id: "credit-1",
  amount: 3000,
  item_id: null,
  wishlist: {
    id: "w-1",
    user_id: "owner-1",
    slug: "christmas",
    user: { username: "nomso" },
  },
};

const openItem = {
  id: "item-2",
  name: "Generator",
  price: 3000,
  contributed: 0,
  funded_at: null,
  wishlist_id: "w-1",
};

describe("allocateWishlistCredit (overflow residue)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue(ownerSession);
  });

  it("lists unallocated credit rows for the owner callout", async () => {
    (prisma.wishlist_contributions.findMany as jest.Mock).mockResolvedValue([
      {
        id: "credit-1",
        amount: 3000,
        created_at: new Date("2026-11-29T10:00:00Z"),
      },
    ]);

    const result = await listWishlistCredits("w-1");

    expect(result.success).toBe(true);
    expect(result.data).toEqual([
      { id: "credit-1", amount: 3000, createdAt: "2026-11-29T10:00:00.000Z" },
    ]);
    expect(prisma.wishlist_contributions.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { wishlist_id: "w-1", item_id: null },
      }),
    );
  });

  it("re-points the credit row onto the chosen item with an atomic take", async () => {
    (prisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback({
        wishlist_contributions: {
          findUnique: jest.fn().mockResolvedValue(creditRow),
          update: jest.fn().mockResolvedValue(creditRow),
        },
        wishlist_items: {
          findUnique: jest.fn().mockResolvedValue(openItem),
        },
        $queryRaw: jest
          .fn()
          .mockResolvedValue([{ filled: 3000, need_before: 3000 }]),
      }),
    );
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue({
      wishlist: { slug: "christmas", user: { username: "nomso" } },
    });

    const result = await allocateWishlistCredit("credit-1", "item-2");

    expect(result.success).toBe(true);
    expect(revalidateSharePath).toHaveBeenCalledWith("nomso", "christmas");
  });

  it("refuses someone who is not the wishlist owner", async () => {
    (prisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback({
        wishlist_contributions: {
          findUnique: jest.fn().mockResolvedValue(creditRow),
        },
      }),
    );
    (auth as jest.Mock).mockResolvedValue({ user: { id: "someone-else" } });

    const result = await allocateWishlistCredit("credit-1", "item-2");

    expect(result.success).toBe(false);
    expect(result.error).toBe("Only the wishlist owner can allocate credit.");
  });

  it("refuses an item that cannot absorb the full credit", async () => {
    (prisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback({
        wishlist_contributions: {
          findUnique: jest.fn().mockResolvedValue(creditRow),
        },
        wishlist_items: {
          findUnique: jest.fn().mockResolvedValue({
            ...openItem,
            price: 2400,
          }),
        },
      }),
    );

    const result = await allocateWishlistCredit("credit-1", "item-2");

    expect(result.success).toBe(false);
    expect(result.error).toContain("can't absorb the full ₦3,000");
  });
});
