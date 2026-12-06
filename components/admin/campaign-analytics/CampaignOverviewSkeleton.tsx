import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonKpiGrid } from "./SkeletonKpiGrid";
import { SkeletonFunnelRows } from "./SkeletonFunnelRows";
import { SkeletonTableCard } from "./SkeletonTableCard";

export function CampaignOverviewSkeleton() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Loading campaign analytics"
    >
      <SkeletonKpiGrid />
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card variant="surface">
          <CardHeader className="space-y-1.5 pb-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3.5 w-64 max-w-full" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-56 w-full" />
          </CardContent>
        </Card>
        <Card variant="surface">
          <CardHeader className="space-y-1.5 pb-2">
            <Skeleton className="h-5 w-28" />
          </CardHeader>
          <CardContent>
            <SkeletonFunnelRows />
          </CardContent>
        </Card>
      </div>
      <SkeletonTableCard columns={4} rows={3} />
    </div>
  );
}
