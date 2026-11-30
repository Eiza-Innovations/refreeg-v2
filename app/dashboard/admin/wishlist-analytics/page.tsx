import { Suspense } from "react";
import { WishlistAnalyticsSkeleton } from "@/components/admin/wishlist-analytics/WishlistAnalyticsSkeleton";
import { WishlistAnalyticsClient } from "./WishlistAnalyticsClient";

export const metadata = { title: "Wishlist analytics | RefreeG Admin" };

export default function Page() {
  return (
    <Suspense fallback={<WishlistAnalyticsSkeleton includeHeader />}>
      <WishlistAnalyticsClient />
    </Suspense>
  );
}
