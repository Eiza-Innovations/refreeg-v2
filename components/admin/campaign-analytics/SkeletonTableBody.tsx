import { Skeleton } from "@/components/ui/skeleton";
import type { SkeletonTableProps } from "@/types/campaign-analytics-types";

export function SkeletonTableBody({
  columns = 4,
  rows = 5,
}: SkeletonTableProps) {
  const gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  return (
    <div className="divide-y divide-hairline">
      <div
        className="grid items-center gap-4 px-4 py-3 sm:px-6"
        style={{ gridTemplateColumns }}
      >
        {Array.from({ length: columns }, (_, index) => (
          <Skeleton key={index} className="h-3 w-full" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <div
          key={rowIndex}
          className="grid items-center gap-4 px-4 py-3.5 sm:px-6"
          style={{
            gridTemplateColumns,
          }}
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-28 sm:w-36" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
          {Array.from({ length: Math.max(0, columns - 1) }, (_, index) => (
            <Skeleton key={index} className="h-4 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}
