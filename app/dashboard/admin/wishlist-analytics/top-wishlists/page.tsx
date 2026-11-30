import { Suspense } from "react";
import { TopWishlistsClient } from "./TopWishlistsClient";

export const metadata = { title: "Top wishlists | RefreeG Admin" };

export default function Page() {
  return (
    <Suspense>
      <TopWishlistsClient />
    </Suspense>
  );
}
