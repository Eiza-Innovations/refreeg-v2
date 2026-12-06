import { Skeleton } from "@/components/ui/skeleton";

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
