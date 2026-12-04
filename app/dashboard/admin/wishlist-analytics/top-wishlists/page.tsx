import { Suspense } from "react";
import { TopWishlistsClient } from "./TopWishlistsClient";

export const metadata = { title: "Top wishlists" };

export default function Page() {
  return (
    <Suspense>
      <TopWishlistsClient />
    </Suspense>
  );
}
