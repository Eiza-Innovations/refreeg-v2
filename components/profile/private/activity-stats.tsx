import { Skeleton } from "@/components/ui/skeleton";
import type { ActivityStat } from "@/components/profile/profile-types";
import { cn } from "@/lib/utils";

interface ActivityStatsProps {
  stats: ActivityStat[];
}

function StatValue({ stat }: { stat: ActivityStat }) {
  if (!stat.available) {
    return <Skeleton className="h-8 w-16 rounded-md" aria-hidden="true" />;
  }
  const isAmount = stat.label === "Total amount given";
  return (
    <span
      className={cn(
        "text-3xl font-medium tracking-tight",
        isAmount ? "font-fraunces text-forest" : "text-ink",
      )}
    >
      {stat.value}
    </span>
  );
}

export function ActivityStats({ stats }: ActivityStatsProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-3",
        stats.length > 3 && "sm:grid-cols-2 lg:grid-cols-4",
      )}
    >
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="rounded-2xl border border-hairline bg-white px-5 py-4 sm:px-6 sm:py-5"
        >
          <p className="text-sm text-ink/60">{stat.label}</p>
          <div className="mt-2 min-h-[2rem]">
            <StatValue stat={stat} />
          </div>
        </div>
      ))}
    </div>
  );
}
