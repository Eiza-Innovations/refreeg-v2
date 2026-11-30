import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const BAR_HEIGHTS = [35, 60, 45, 80, 50, 95, 70, 40, 85, 65, 55, 75];

export function WishlistAnalyticsSkeleton({
  includeHeader = false,
}: {
  includeHeader?: boolean;
}) {
  return (
    <div
      className="space-y-4 sm:space-y-6"
      role="status"
      aria-label="Loading wishlist analytics"
    >
      {/* Optional header skeleton for Suspense fallback before AnalyticsHeader mounts */}
      {includeHeader && (
        <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-7 w-52 sm:h-8" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-36 rounded-lg" />
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index} variant="surface" className="p-4">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-4 w-12" />
            </div>
          </Card>
        ))}
      </div>

      {/* Gifts over time (3fr) + Top gifted items (2fr) */}
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card variant="surface" className="min-w-0">
          <CardHeader className="space-y-1.5 pb-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3.5 w-56 max-w-full" />
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex h-32 items-end gap-1.5 sm:h-40 sm:gap-2">
                {BAR_HEIGHTS.map((height, index) => (
                  <Skeleton
                    key={index}
                    className="flex-1 rounded-t-sm"
                    style={{ height: `${height}%` }}
                  />
                ))}
              </div>
              <div className="flex justify-between gap-2 pt-1">
                {Array.from({ length: 6 }, (_, index) => (
                  <Skeleton key={index} className="h-2.5 w-8" />
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card variant="surface" className="min-w-0">
          <CardHeader className="space-y-1.5 pb-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3.5 w-40" />
          </CardHeader>
          <CardContent>
            <ul className="space-y-3.5">
              {Array.from({ length: 4 }, (_, index) => (
                <li key={index} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <Skeleton className="h-4 w-3/5" />
                    <Skeleton className="h-3.5 w-14" />
                  </div>
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-1.5 w-24 shrink-0 sm:w-auto sm:flex-1" />
                    <Skeleton className="ml-auto h-3 w-20" />
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Top wishlists table */}
      <Card variant="surface" className="min-w-0 overflow-hidden py-0">
        <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 border-b border-hairline px-4 py-3 sm:px-6">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-20" />
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-hairline">
            {/* Table header row */}
            <div className="grid grid-cols-3 gap-4 px-4 py-3 sm:grid-cols-6 sm:px-6">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-14" />
              <Skeleton className="hidden h-3 w-20 sm:block" />
              <Skeleton className="hidden h-3 w-10 sm:block" />
              <Skeleton className="hidden h-3 w-12 sm:block" />
            </div>
            {/* 5 placeholder table rows */}
            {Array.from({ length: 5 }, (_, rowIndex) => (
              <div
                key={rowIndex}
                className="grid grid-cols-3 items-center gap-4 px-4 py-3.5 sm:grid-cols-6 sm:px-6"
              >
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-28 sm:w-36" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-3 w-12" />
                </div>
                <div className="flex items-center gap-2">
                  <Skeleton className="h-1.5 w-14 sm:w-20" />
                  <Skeleton className="h-3.5 w-8" />
                </div>
                <Skeleton className="hidden h-4 w-24 sm:block" />
                <Skeleton className="hidden h-4 w-8 sm:block" />
                <Skeleton className="hidden h-5 w-16 rounded-full sm:block" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
