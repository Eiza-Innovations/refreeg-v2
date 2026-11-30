"use client";

import { useEffect, useState } from "react";

import { listBookmarkedKeys } from "@/actions/users/saved-actions";
import { PublicWishlistCarousel } from "@/components/wishlist/public-wishlist-carousel";
import type { DiscoverableWishlist } from "@/types";

export function HomeWishlistCarouselClient({
  items,
}: {
  items: DiscoverableWishlist[];
}) {
  const [savedKeys, setSavedKeys] = useState<string[]>([]);

  useEffect(() => {
    listBookmarkedKeys()
      .then(setSavedKeys)
      .catch(() => setSavedKeys([]));
  }, []);

  return (
    <PublicWishlistCarousel
      key={savedKeys.length > 0 ? "saved" : "initial"}
      items={items}
      savedKeys={savedKeys}
    />
  );
}
