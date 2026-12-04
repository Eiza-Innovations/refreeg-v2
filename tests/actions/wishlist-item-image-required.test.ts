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

// Commission pricing is computed on the server; the env flags keep it off so
// the test stays focused on the image gate and the commission branch is inert.
delete process.env.WISHLIST_COMMISSION_BPS;
delete process.env.WISHLIST_COMMISSION_ENABLED;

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
  price: 80000,
  contributed: 0,
  note: null,
  image_url: null,
  sort_order: 0,
  funded_at: null,
  created_at: new Date(),
  updated_at: new Date(),
  pricing_version: 1,
  commission_rate_bps: 0,
  commission_amount: 0,
  funding_target: null,
  legacy_net_baseline: 0,
  net_allocated: 0,
  commission_collected: 0,
  commission_applied_at: null,
  ...data,
});

/** requireOwnedItem shape (findUnique with include). */
const ownedItem = (overrides: Record<string, unknown> = {}) => ({
  id: "item-1",
  name: "Desk",
  price: 80000,
  contributed: 0,
  funded_at: null,
  image_url: null,
  wishlist: {
    user_id: "owner-1",
    slug: "christmas",
    user: { username: "nomso" },
  },
  _count: { contributions: 0 },
  ...overrides,
});

describe("addWishlistItem — mandatory image", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue({ user: { id: "owner-1" } });
    (prisma.wishlists.findUnique as jest.Mock).mockResolvedValue(ownedWishlist);
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([]);
  });

  it("rejects a new item with no image and never reaches the database", async () => {
    const result = await addWishlistItem("w-1", {
      name: "Desk",
      price: 80000,
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe("Add a photo for every item.");
    expect(prisma.wishlist_items.create).not.toHaveBeenCalled();
  });

  it("rejects an empty or null image the same way", async () => {
    const empty = await addWishlistItem("w-1", {
      name: "Desk",
      price: 80000,
      imageUrl: "",
    });
    const nulled = await addWishlistItem("w-1", {
      name: "Desk",
      price: 80000,
      imageUrl: null,
    });

    expect(empty.success).toBe(false);
    expect(empty.error).toBe("Add a photo for every item.");
    expect(nulled.success).toBe(false);
    expect(nulled.error).toBe("Add a photo for every item.");
    expect(prisma.wishlist_items.create).not.toHaveBeenCalled();
  });

  it("creates the item when an image is supplied and stores its key", async () => {
    (prisma.wishlist_items.create as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(createdItem(data as Record<string, unknown>)),
    );

    const result = await addWishlistItem("w-1", {
      name: "Desk",
      price: 80000,
      imageUrl: "uploads/wishlist-items/desk.jpg",
    });

    expect(result.success).toBe(true);
    const created = (prisma.wishlist_items.create as jest.Mock).mock.calls[0][0]
      .data;
    expect(created.image_url).toBe("uploads/wishlist-items/desk.jpg");
  });
});

describe("updateWishlistItem — can't clear an existing image without a replacement", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue({ user: { id: "owner-1" } });
  });

  it("refuses to clear an existing image to an empty string", async () => {
    (prisma.wishlist_items as any).findUnique = jest
      .fn()
      .mockResolvedValue(
        ownedItem({ image_url: "uploads/wishlist-items/desk.jpg" }),
      );

    const result = await updateWishlistItem("item-1", { imageUrl: "" });

    expect(result.success).toBe(false);
    expect(result.error).toBe(
      "Add a replacement photo before removing this item's image.",
    );
    expect(prisma.wishlist_items.update).not.toHaveBeenCalled();
  });

  it("refuses to clear an existing image to null", async () => {
    (prisma.wishlist_items as any).findUnique = jest
      .fn()
      .mockResolvedValue(
        ownedItem({ image_url: "uploads/wishlist-items/desk.jpg" }),
      );

    const result = await updateWishlistItem("item-1", { imageUrl: null });

    expect(result.success).toBe(false);
    expect(result.error).toBe(
      "Add a replacement photo before removing this item's image.",
    );
    expect(prisma.wishlist_items.update).not.toHaveBeenCalled();
  });

  it("lets the owner replace an existing image with a new one", async () => {
    (prisma.wishlist_items as any).findUnique = jest
      .fn()
      .mockResolvedValue(
        ownedItem({ image_url: "uploads/wishlist-items/old.jpg" }),
      );
    (prisma.wishlist_items.update as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(createdItem(data as Record<string, unknown>)),
    );

    const result = await updateWishlistItem("item-1", {
      imageUrl: "uploads/wishlist-items/new.jpg",
    });

    expect(result.success).toBe(true);
    const updated = (prisma.wishlist_items.update as jest.Mock).mock.calls[0][0]
      .data;
    expect(updated.image_url).toBe("uploads/wishlist-items/new.jpg");
  });

  it("lets the owner upload a photo to a legacy item that has none", async () => {
    // Legacy item: no image, but the wishlist stays live and editable.
    (prisma.wishlist_items as any).findUnique = jest
      .fn()
      .mockResolvedValue(ownedItem({ image_url: null }));
    (prisma.wishlist_items.update as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(createdItem(data as Record<string, unknown>)),
    );

    const result = await updateWishlistItem("item-1", {
      imageUrl: "uploads/wishlist-items/first.jpg",
    });

    expect(result.success).toBe(true);
    const updated = (prisma.wishlist_items.update as jest.Mock).mock.calls[0][0]
      .data;
    expect(updated.image_url).toBe("uploads/wishlist-items/first.jpg");
  });

  it("lets the owner edit a legacy no-image item's name without forcing a photo", async () => {
    (prisma.wishlist_items as any).findUnique = jest
      .fn()
      .mockResolvedValue(ownedItem({ image_url: null }));
    (prisma.wishlist_items.update as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(createdItem(data as Record<string, unknown>)),
    );

    const result = await updateWishlistItem("item-1", { name: "Renamed desk" });

    expect(result.success).toBe(true);
    const updated = (prisma.wishlist_items.update as jest.Mock).mock.calls[0][0]
      .data;
    expect(updated.name).toBe("Renamed desk");
    // image_url is not in the patch, so it is left untouched.
    expect(updated).not.toHaveProperty("image_url");
  });
});
