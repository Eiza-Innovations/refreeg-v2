import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-error";
import { P, Span } from "@/components/marketing/Typography";
import type { ActivityStatsProps } from "@/types/profile-types";

import { cn } from "@/lib/utils";

export function ActivityStats({ stats }: ActivityStatsProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-3",
        stats.length > 3 && "sm:grid-cols-2 lg:grid-cols-4",
      )}
    >
      {stats.map((stat) => (
        <Card
          variant="surface"
          key={stat.label}
          className="rounded-2xl border border-hairline bg-white px-5 py-4 sm:px-6 sm:py-5"
        >
          <P className="md:text-sm text-sm text-ink/60">{stat.label}</P>
          <div className="mt-2 min-h-[2rem]">
            {stat.error ? (
              <FieldError message={stat.error} />
            ) : (
              <Span
                className={cn(
                  "text-3xl font-medium tracking-tight",
                  stat.isAmount ? "font-fraunces text-forest" : "text-ink",
                )}
              >
                {stat.value}
              </Span>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
