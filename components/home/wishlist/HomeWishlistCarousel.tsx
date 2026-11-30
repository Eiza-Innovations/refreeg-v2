import { listDiscoverableWishlists } from "@/actions/wishlists/wishlist-actions";
import { HomeWishlistCarouselClient } from "./HomeWishlistCarouselClient";

export async function HomeWishlistCarousel() {
  const res = await listDiscoverableWishlists(12);
  const items = res.success ? (res.data ?? []) : [];

  if (items.length === 0) return null;

  return <HomeWishlistCarouselClient items={items} />;
}
