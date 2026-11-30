import { Suspense } from "react";
import { WishlistAnalyticsClient } from "./WishlistAnalyticsClient";

export const metadata = { title: "Wishlist analytics | RefreeG Admin" };

export default function Page() {
  return (
    <Suspense>
      <WishlistAnalyticsClient />
    </Suspense>
  );
}
