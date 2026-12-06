import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { SkeletonTableProps } from "@/types/campaign-analytics-types";
import { SkeletonTableBody } from "./SkeletonTableBody";

export function SkeletonTableCard({
  columns = 4,
  rows = 5,
}: SkeletonTableProps) {
  return (
    <Card variant="surface" className="overflow-hidden py-0">
      <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-hairline px-4 py-3 sm:px-6">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-20" />
      </CardHeader>
      <CardContent className="p-0">
        <SkeletonTableBody columns={columns} rows={rows} />
      </CardContent>
    </Card>
  );
}
