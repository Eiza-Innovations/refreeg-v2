import { cn } from "@/lib/utils";

/** Placeholder card while results load. */
export function DiscoverCardSkeleton({
  tone = "surface",
}: {
  tone?: "surface" | "sand";
}) {
  return (
    <div
      className={cn(
        "flex h-full min-h-[300px] flex-col overflow-hidden rounded-2xl",
        tone === "sand" ? "bg-sand/60" : "bg-surface",
      )}
      aria-hidden="true"
    >
      {tone === "surface" && (
        <div className="aspect-[2.15/1] w-full bg-cream-muted/70" />
      )}
      <div className="space-y-3 p-4">
        <div className="h-4 w-4/5 rounded-full bg-cream-muted" />
        <div className="h-4 w-1/2 rounded-full bg-cream-muted" />
        <div className="h-3 w-2/5 rounded-full bg-cream-muted" />
        <div className="h-1.5 w-full rounded-full bg-cream-muted" />
        <div className="flex justify-between">
          <div className="h-3 w-1/3 rounded-full bg-cream-muted" />
          <div className="h-3 w-1/5 rounded-full bg-cream-muted" />
        </div>
      </div>
    </div>
  );
}
