import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div
      className="space-y-4 sm:space-y-6"
      role="status"
      aria-label="Loading top wishlists"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-48" />
          <Skeleton className="h-7 w-44 sm:h-8" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-36 rounded-lg" />
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
      </div>

      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
