import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function SkeletonAnalyticsHeader({ crumb = true }: { crumb?: boolean }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="space-y-1">
        {crumb && <Skeleton className="h-3 w-40" />}
        <Skeleton className="h-7 w-56 md:h-8" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-9 w-36 rounded-lg" />
        <Skeleton className="h-9 w-40 rounded-lg" />
        <Skeleton className="h-9 w-24 rounded-lg" />
      </div>
    </div>
  );
}

function SkeletonKpiGrid() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index} variant="surface">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-3.5 w-28" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function SkeletonFunnelRows() {
  return (
    <ul className="space-y-3">
      {Array.from({ length: 5 }, (_, index) => (
        <li
          key={index}
          className="grid grid-cols-[6.5rem_1fr_3.25rem_2.75rem] items-center gap-2 sm:grid-cols-[9rem_1fr_4rem_3.5rem] sm:gap-3"
        >
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-3.5 w-full" />
        </li>
      ))}
    </ul>
  );
}

export function SkeletonTableBody({
  columns = 4,
  rows = 5,
}: {
  columns?: number;
  rows?: number;
}) {
  return (
    <div className="divide-y divide-hairline">
      <div
        className="grid items-center gap-4 px-4 py-3 sm:px-6"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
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
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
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

function SkeletonTableCard({
  columns = 4,
  rows = 5,
}: {
  columns?: number;
  rows?: number;
}) {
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

export function CampaignOverviewSkeleton({
  includeHeader = false,
}: {
  includeHeader?: boolean;
}) {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Loading campaign analytics"
    >
      {includeHeader && <SkeletonAnalyticsHeader />}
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

export function FundingVelocitySkeleton({
  includeHeader = false,
}: {
  includeHeader?: boolean;
}) {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Loading funding velocity"
    >
      {includeHeader && <SkeletonAnalyticsHeader />}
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

export function DropOffSkeleton({
  includeHeader = false,
}: {
  includeHeader?: boolean;
}) {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Loading drop-off points"
    >
      {includeHeader && <SkeletonAnalyticsHeader />}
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

export function FraudRiskSkeleton({
  includeHeader = false,
}: {
  includeHeader?: boolean;
}) {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Loading fraud risk indicators"
    >
      {includeHeader && <SkeletonAnalyticsHeader crumb={true} />}
      <SkeletonKpiGrid />
      <SkeletonTableCard columns={4} rows={10} />
    </div>
  );
}
