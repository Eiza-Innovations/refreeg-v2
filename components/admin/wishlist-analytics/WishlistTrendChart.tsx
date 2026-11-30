import { Small } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import type { WishlistTrendPoint } from "@/types/wishlist-analytics-types";

/** Vertical bar chart of gift volume per bucket. Pure CSS so it carries design tokens, no chart dependency. */
export function WishlistTrendChart({
  series,
}: {
  series: WishlistTrendPoint[];
}) {
  const max = Math.max(1, ...series.map((point) => point.amount));
  // Sparse x-axis labels keep 24-hour and 31-day windows readable.
  const labelStep = series.length > 16 ? Math.ceil(series.length / 8) : 1;

  return (
    <div className="space-y-2">
      <div
        className="flex h-40 items-end gap-1"
        role="img"
        aria-label="Gift volume over the reporting period"
      >
        {series.map((point, index) => {
          const heightPct = (point.amount / max) * 100;
          return (
            <div
              key={index}
              className="flex flex-1 items-end self-stretch"
              title={`${point.label} · ${point.count} gifts`}
            >
              <div
                className={cn(
                  "w-full rounded-t-sm",
                  point.amount > 0 ? "bg-blue-accent/80" : "bg-cream-muted",
                )}
                style={{
                  height: `${Math.max(heightPct, point.amount > 0 ? 3 : 1)}%`,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-1">
        {series.map((point, index) => (
          <Small
            key={index}
            className={cn(
              "flex-1 text-center text-[9px] leading-none text-ink/40",
              index % labelStep !== 0 && "invisible",
            )}
          >
            {point.label}
          </Small>
        ))}
      </div>
    </div>
  );
}
