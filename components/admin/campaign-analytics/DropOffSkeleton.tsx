import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonFunnelRows } from "./SkeletonFunnelRows";

export function DropOffSkeleton() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Loading drop-off points"
    >
      <Card variant="surface">
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-3.5 w-28" />
        </CardHeader>
        <CardContent>
          <SkeletonFunnelRows />
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card variant="surface">
          <CardHeader className="pb-3">
            <Skeleton className="h-5 w-48" />
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {Array.from({ length: 3 }, (_, index) => (
                <li
                  key={index}
                  className="grid grid-cols-[1fr_6rem_2.5rem] items-center gap-2 sm:grid-cols-[1fr_8rem_2.5rem] sm:gap-3"
                >
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-2 w-full" />
                  <Skeleton className="h-4 w-full" />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card variant="surface">
          <CardHeader className="pb-3">
            <Skeleton className="h-5 w-32" />
          </CardHeader>
          <CardContent className="space-y-4">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="flex items-center justify-between gap-4"
              >
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
