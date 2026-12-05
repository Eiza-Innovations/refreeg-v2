import { Skeleton } from "@/components/ui/skeleton";

export default function ProfileOverviewLoading() {
  return (
    <div
      className="mx-auto w-full max-w-[1200px] space-y-4 px-4 py-6 sm:px-6 lg:px-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading your profile"
    >
      <div className="flex flex-col gap-4 rounded-2xl border border-hairline bg-white p-5 sm:p-6 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4 sm:gap-6">
          <Skeleton className="h-16 w-16 rounded-full sm:h-20 sm:w-20" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-48 max-w-full rounded-lg" />
            <Skeleton className="h-4 w-64 max-w-full rounded-full" />
          </div>
        </div>
        <div className="flex gap-3">
          <Skeleton className="h-10 w-36 rounded-lg" />
          <Skeleton className="h-10 w-32 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-hairline bg-white px-5 py-4 sm:px-6 sm:py-5"
          >
            <Skeleton className="h-4 w-32 rounded-full" />
            <Skeleton className="mt-3 h-8 w-20 rounded-md" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6 sm:px-8">
            <Skeleton className="h-3.5 w-32 rounded-full" />
            <div className="mt-2 space-y-0">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-6 border-b border-hairline py-4 last:border-b-0"
                >
                  <Skeleton className="h-4 w-24 rounded-full" />
                  <Skeleton className="h-4 w-40 rounded-full" />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
            <Skeleton className="h-5 w-56 rounded-md" />
            <Skeleton className="mt-2 h-4 w-full rounded-full" />
            <Skeleton className="mt-1 h-4 w-3/4 rounded-full" />
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-hairline px-4 py-3">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-36 rounded-md" />
                  <Skeleton className="h-3 w-44 rounded-full" />
                </div>
                <Skeleton className="h-6 w-6 rounded-full" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-hairline px-4 py-3">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-24 rounded-md" />
                  <Skeleton className="h-3 w-52 rounded-full" />
                </div>
                <Skeleton className="h-6 w-6 rounded-full" />
              </div>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
            <Skeleton className="h-3.5 w-40 rounded-full" />
            <Skeleton className="mt-4 h-20 w-full rounded-xl" />
          </div>
          <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-32 rounded-full" />
              <Skeleton className="h-7 w-28 rounded-full" />
            </div>
            <Skeleton className="mt-4 h-4 w-32 rounded-full" />
          </div>
          <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <div className="mt-2">
              <div className="flex items-center justify-between py-3">
                <Skeleton className="h-4 w-14 rounded-full" />
                <Skeleton className="h-4 w-44 rounded-full" />
              </div>
              <div className="flex items-center justify-between py-3">
                <Skeleton className="h-4 w-14 rounded-full" />
                <Skeleton className="h-4 w-32 rounded-full" />
              </div>
            </div>
            <Skeleton className="mt-3 h-3 w-56 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
