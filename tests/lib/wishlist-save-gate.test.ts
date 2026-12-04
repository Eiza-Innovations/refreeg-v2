jest.mock("@/actions/wishlists/wishlist-actions", () => ({
  createWishlist: jest.fn(),
  addWishlistItem: jest.fn(),
}));

import {
  createWishlist,
  addWishlistItem,
} from "@/actions/wishlists/wishlist-actions";
import { saveWishlistWithItems } from "@/lib/wishlist/save-wishlist";
import type { ItemRow } from "@/lib/wishlist/item-rows";

const row = (overrides: Partial<ItemRow> = {}): ItemRow => ({
  name: "Desk",
  price: "80000",
  note: "",
  imageUrl: "uploads/wishlist-items/desk.jpg",
  uploading: false,
  ...overrides,
});

const createdWishlist = {
  success: true,
  data: { id: "w-1", slug: "nomsos-wishlist", title: "Nomso's Wishlist" },
};

describe("saveWishlistWithItems — mandatory image gate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (createWishlist as jest.Mock).mockResolvedValue(createdWishlist);
    (addWishlistItem as jest.Mock).mockResolvedValue({ success: true });
  });

  it("refuses to create the wishlist when any row is missing a photo", async () => {
    const result = await saveWishlistWithItems({
      title: "Nomso's Wishlist",
      message: "",
      rows: [row(), row({ name: "Headphones", imageUrl: "" })],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(
        "Every item needs a photo. Add a photo to each item before creating your wishlist.",
      );
    }
    // The wishlist header is never created, so nothing partial is published.
    expect(createWishlist).not.toHaveBeenCalled();
    expect(addWishlistItem).not.toHaveBeenCalled();
  });

  it("refuses when a row image is only whitespace", async () => {
    const result = await saveWishlistWithItems({
      title: "Nomso's Wishlist",
      message: "",
      rows: [row({ imageUrl: "   " })],
    });

    expect(result.ok).toBe(false);
    expect(createWishlist).not.toHaveBeenCalled();
  });

  it("creates the wishlist and adds every item when all rows have photos", async () => {
    const result = await saveWishlistWithItems({
      title: "Nomso's Wishlist",
      message: "",
      rows: [
        row({ name: "Desk", imageUrl: "uploads/wishlist-items/desk.jpg" }),
        row({
          name: "Headphones",
          imageUrl: "uploads/wishlist-items/phones.jpg",
        }),
      ],
    });

    expect(result.ok).toBe(true);
    expect(createWishlist).toHaveBeenCalledTimes(1);
    expect(addWishlistItem).toHaveBeenCalledTimes(2);
  });
});
