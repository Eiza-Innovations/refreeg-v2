import { P } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import type { BreetSummaryCardsProps } from "@/types/breet-report-types";

export function BreetSummaryCards({
  items,
  className,
}: BreetSummaryCardsProps) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>
      {items.map(({ label, value, tone }) => (
        <div
          key={label}
          className="rounded-2xl border border-hairline bg-surface p-4"
        >
          <P className="text-sm text-ink/60 md:text-sm">{label}</P>
          <P
            className={cn(
              "mt-1 break-words font-fraunces text-xl text-ink sm:text-2xl md:text-2xl",
              tone === "alert" && "text-rust",
            )}
          >
            {value}
          </P>
        </div>
      ))}
    </div>
  );
}
