"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { AnalyticsHeader } from "@/components/admin/campaign-analytics/AnalyticsHeader";
import { useAnalyticsPeriod } from "@/hooks/use-campaign-analytics";
import { useTopWishlists } from "@/hooks/use-wishlist-analytics";
import { downloadCsv } from "@/lib/download-csv";
import { wishlistAnalyticsColumns } from "./columns";

const BASE = "/dashboard/admin/wishlist-analytics";

export function TopWishlistsClient() {
  const router = useRouter();
  const { period } = useAnalyticsPeriod();
  const top = useTopWishlists(period);
  const [pageIndex, setPageIndex] = useState(0);
  const columns = useMemo(() => wishlistAnalyticsColumns(), []);

  const handleExport = () => {
    if (!top.data) return;
    downloadCsv(
      `wishlist-top-${period}`,
      [
        "Wishlist",
        "Owner",
        "Status",
        "Items",
        "Gifts (₦)",
        "Gift count",
        "Raised (₦)",
        "Target (₦)",
      ],
      top.data.map((row) => [
        row.title,
        row.owner,
        row.status,
        row.itemCount,
        Math.round(row.giftsTotal),
        row.giftsCount,
        Math.round(row.raisedTotal),
        Math.round(row.targetTotal),
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        crumb="Top wishlists"
        title="Top wishlists"
        description="Wishlists ranked by gift volume received this period."
        landingHref={BASE}
        crumbRootLabel="Wishlist analytics"
        onExport={top.data && top.data.length > 0 ? handleExport : undefined}
      />

      {top.error ? (
        <EmptyState
          variant="page"
          className="py-16"
          icon={<AlertTriangle className="h-7 w-7 text-rust" />}
          title="Wishlist analytics are unavailable"
          description={top.error}
          action={
            <Button variant="ink" size="sm" onClick={() => router.refresh()}>
              Try again
            </Button>
          }
        />
      ) : top.isLoading || !top.data ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : top.data.length === 0 ? (
        <EmptyState
          className="py-16"
          title="No wishlist gifts in this period"
          description="Wishlists that receive gifts will rank here as contributions come in."
        />
      ) : (
        <DataTable
          columns={columns}
          data={top.data}
          pageSize={10}
          pageIndex={pageIndex}
          onPageIndexChange={setPageIndex}
          pagination
        />
      )}
    </div>
  );
}
