import { Skeleton } from "@/components/ui/skeleton";

export function HomeWishlistCarouselSkeleton() {
  return (
    <section className="py-16 bg-surface" aria-hidden="true">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <Skeleton className="h-3 w-32 mb-3" />
          <Skeleton className="h-12 w-full max-w-xl mb-4" />
          <Skeleton className="h-4 w-full max-w-md" />
        </div>

        <div className="flex gap-6 overflow-hidden pb-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex-shrink-0 w-[280px] md:w-[320px] rounded-2xl overflow-hidden"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="p-5 space-y-3">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-1 w-full rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
