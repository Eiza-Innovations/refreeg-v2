jest.mock("@/lib/prisma", () => ({
  prisma: {
    wishlists: { findUnique: jest.fn() },
    wishlist_items: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock("@/lib/auth/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/wishlist/payout.server", () => ({
  revalidateSharePath: jest.fn(),
}));

import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import {
  addWishlistItem,
  updateWishlistItem,
} from "@/actions/wishlists/wishlist-item-actions";

process.env.WISHLIST_COMMISSION_BPS = "500";
process.env.WISHLIST_COMMISSION_ENABLED = "1";

const ownedWishlist = {
  id: "w-1",
  slug: "christmas",
  user_id: "owner-1",
  user: { username: "nomso" },
};

const createdItem = (data: Record<string, unknown>) => ({
  id: "item-1",
  wishlist_id: "w-1",
  name: "Desk",
  price: 100000,
  contributed: 0,
  note: null,
  image_url: null,
  sort_order: 0,
  funded_at: null,
  created_at: new Date(),
  updated_at: new Date(),
  pricing_version: 3,
  commission_rate_bps: 500,
  commission_amount: 5000,
  funding_target: 100000,
  legacy_net_baseline: 0,
  net_allocated: 0,
  commission_collected: 0,
  commission_applied_at: new Date(),
  ...data,
});

describe("addWishlistItem / updateWishlistItem — commission pricing", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue({ user: { id: "owner-1" } });
    (prisma.wishlists.findUnique as jest.Mock).mockResolvedValue(ownedWishlist);
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([]);
  });

  it("creates a 100,000 item priced at its item price with a 5,000 deduction budget", async () => {
    (prisma.wishlist_items.create as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(createdItem(data as Record<string, unknown>)),
    );

    const result = await addWishlistItem("w-1", {
      name: "Desk",
      price: 100000,
      imageUrl: "uploads/wishlist-items/desk.jpg",
    });

    expect(result.success).toBe(true);
    const created = (prisma.wishlist_items.create as jest.Mock).mock.calls[0][0]
      .data;
    expect(created.price).toBe(100000);
    expect(Number(created.commission_amount)).toBe(5000);
    // Deduction model: givers fund the item price; commission is carved out.
    expect(Number(created.funding_target)).toBe(100000);
    expect(created.pricing_version).toBe(3);
    expect(created.commission_rate_bps).toBe(500);
    expect(created.commission_applied_at).toBeInstanceOf(Date);
  });

  it("ignores any client-supplied commission/target — server computes authoritatively", async () => {
    (prisma.wishlist_items.create as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(createdItem(data as Record<string, unknown>)),
    );

    // The action input shape has no commission field; only name/price/note/image.
    await addWishlistItem("w-1", {
      name: "Desk",
      price: 200000,
      imageUrl: "uploads/wishlist-items/desk.jpg",
    });

    const created = (prisma.wishlist_items.create as jest.Mock).mock.calls[0][0]
      .data;
    expect(Number(created.funding_target)).toBe(200000); // item price, not a client value
    expect(Number(created.commission_amount)).toBe(10000); // 5% deduction budget
  });

  it("editing an unfunded item to 200,000 yields a 10,000 deduction budget with no compounding", async () => {
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      { id: "item-1", sort_order: 0 },
    ]);
    // requireOwnedItem: unfunded, no contributions.
    const ownedItem = {
      id: "item-1",
      name: "Desk",
      price: 100000,
      contributed: 0,
      funded_at: null,
      image_url: "uploads/wishlist-items/desk.jpg",
      wishlist: {
        user_id: "owner-1",
        slug: "christmas",
        user: { username: "nomso" },
      },
      _count: { contributions: 0 },
    };
    // requireOwnedItem uses findUnique with include; mock the top-level findUnique.
    (prisma.wishlist_items as any).findUnique = jest
      .fn()
      .mockResolvedValue(ownedItem);
    (prisma.wishlist_items.update as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(createdItem({ price: 200000, ...data })),
    );

    const result = await updateWishlistItem("item-1", { price: 200000 });

    expect(result.success).toBe(true);
    const updated = (prisma.wishlist_items.update as jest.Mock).mock.calls[0][0]
      .data;
    expect(updated.price).toBe(200000);
    expect(Number(updated.funding_target)).toBe(200000);
    expect(Number(updated.commission_amount)).toBe(10000);
  });

  it("rejects a price change on an item that has contributions (price locked once funding begins)", async () => {
    const ownedItem = {
      id: "item-1",
      name: "Desk",
      price: 100000,
      contributed: 5000,
      funded_at: null,
      image_url: "uploads/wishlist-items/desk.jpg",
      wishlist: {
        user_id: "owner-1",
        slug: "christmas",
        user: { username: "nomso" },
      },
      _count: { contributions: 1 },
    };
    (prisma.wishlist_items as any).findUnique = jest
      .fn()
      .mockResolvedValue(ownedItem);

    const result = await updateWishlistItem("item-1", { price: 200000 });

    expect(result.success).toBe(false);
    expect(result.error).toBe(
      "This item has contributions, so its price is locked",
    );
    expect(prisma.wishlist_items.update).not.toHaveBeenCalled();
  });

  it("rejects a price change on a funded item even with zero net (funded_at locks)", async () => {
    const ownedItem = {
      id: "item-1",
      name: "Desk",
      price: 100000,
      contributed: 105000,
      funded_at: new Date(),
      image_url: "uploads/wishlist-items/desk.jpg",
      wishlist: {
        user_id: "owner-1",
        slug: "christmas",
        user: { username: "nomso" },
      },
      _count: { contributions: 3 },
    };
    (prisma.wishlist_items as any).findUnique = jest
      .fn()
      .mockResolvedValue(ownedItem);

    const result = await updateWishlistItem("item-1", { price: 80000 });

    expect(result.success).toBe(false);
    expect(result.error).toBe(
      "This item has contributions, so its price is locked",
    );
  });
});
