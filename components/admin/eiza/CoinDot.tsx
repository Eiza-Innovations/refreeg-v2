import { Span } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";

export function CoinDot({ className }: { className?: string }) {
  return (
    <Span className={cn("h-4 w-4 shrink-0 rounded-full bg-gold", className)} />
  );
}
