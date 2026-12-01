import { Small } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import type { TrendBarChartProps } from "@/types/campaign-analytics-types";

/** Vertical bar chart of one trend value per bucket. Pure CSS so it carries design tokens, no chart dependency. */
export function TrendBarChart({
  series,
  measure,
  ariaLabel,
  hint,
}: TrendBarChartProps) {
  const max = Math.max(1, ...series.map((point) => point[measure]));
  // Sparse x-axis labels keep 24-hour and 31-day windows readable across mobile & desktop.
  const desktopStep = series.length > 16 ? Math.ceil(series.length / 8) : 1;
  const mobileStep = series.length > 8 ? Math.ceil(series.length / 5) : 1;

  return (
    <div className="w-full min-w-0 space-y-2">
      <div
        className="flex h-32 items-end gap-[2px] sm:h-40 sm:gap-1"
        role="img"
        aria-label={ariaLabel}
      >
        {series.map((point, index) => {
          const value = point[measure];
          return (
            <div
              key={index}
              className="flex min-w-0 flex-1 items-end self-stretch"
              title={`${point.label} · ${hint(point)}`}
            >
              <div
                className={cn(
                  "w-full rounded-t-[2px] sm:rounded-t-sm",
                  value > 0 ? "bg-blue-accent/80" : "bg-cream-muted",
                )}
                style={{
                  height: `${Math.max((value / max) * 100, value > 0 ? 3 : 1)}%`,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-[2px] sm:gap-1">
        {series.map((point, index) => {
          const showMobile = index % mobileStep === 0;
          const showDesktop = index % desktopStep === 0;
          return (
            <div key={index} className="relative min-w-0 flex-1">
              <Small
                className={cn(
                  "block whitespace-nowrap text-center text-[9px] leading-none tabular-nums text-ink/40",
                  !showMobile && "hidden",
                  showDesktop ? "sm:block" : "sm:hidden",
                )}
              >
                {point.label}
              </Small>
            </div>
          );
        })}
      </div>
    </div>
  );
}
