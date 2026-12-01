import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** KPI row and two chart cards while user analytics load. */
export function UserAnalyticsSkeleton() {
  return (
    <div
      className="space-y-4 sm:space-y-6"
      role="status"
      aria-label="Loading user analytics"
    >
      <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index} variant="surface" className="space-y-3 p-4">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-7 w-24" />
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        {Array.from({ length: 2 }, (_, index) => (
          <Card key={index} variant="surface" className="min-w-0">
            <CardHeader className="space-y-1.5 pb-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-3.5 w-56 max-w-full" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-32 w-full sm:h-40" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
