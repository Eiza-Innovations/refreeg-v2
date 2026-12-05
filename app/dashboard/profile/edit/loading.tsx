import { Skeleton } from "@/components/ui/skeleton";

export default function EditProfileLoading() {
  return (
    <div
      className="mx-auto w-full max-w-[1200px] space-y-4 px-4 py-6 sm:px-6 lg:px-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading your profile editor"
    >
      <Skeleton className="h-4 w-24 rounded-full" />
      <Skeleton className="h-10 w-52 max-w-full rounded-lg" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6 rounded-2xl border border-hairline bg-white p-5 sm:p-6 sm:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-full sm:h-20 sm:w-20" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-36 rounded-full" />
              <Skeleton className="h-3 w-44 rounded-full" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3.5 w-24 rounded-full" />
                <Skeleton className="h-11 w-full rounded-lg" />
                <Skeleton className="h-3 w-40 rounded-full" />
              </div>
            ))}
            <div className="space-y-2 sm:col-span-2">
              <Skeleton className="h-3.5 w-36 rounded-full" />
              <div className="flex gap-2">
                <Skeleton className="h-9 w-24 rounded-full" />
                <Skeleton className="h-9 w-24 rounded-full" />
                <Skeleton className="h-9 w-36 rounded-full" />
              </div>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="mt-3 h-32 w-full rounded-xl" />
            <Skeleton className="mt-2 h-3 w-32 rounded-full" />
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <Skeleton className="h-11 w-40 rounded-lg" />
        <Skeleton className="h-11 w-28 rounded-lg" />
      </div>
    </div>
  );
}
