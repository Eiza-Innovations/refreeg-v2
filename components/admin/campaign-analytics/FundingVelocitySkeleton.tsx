import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonTableCard } from "./SkeletonTableCard";

export function FundingVelocitySkeleton() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Loading funding velocity"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 w-60 rounded-lg" />
        <Skeleton className="h-9 w-44 rounded-lg" />
        <Skeleton className="h-9 w-44 rounded-lg" />
        <Skeleton className="h-9 w-28 rounded-lg" />
      </div>
      <SkeletonTableCard columns={6} rows={8} />
    </div>
  );
}
