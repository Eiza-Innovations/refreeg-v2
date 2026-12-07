import type { KpiCardProps } from "@/types/campaign-analytics-props-types";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Heading, Small } from "@/components/marketing/Typography";
import { signedChange } from "@/lib/campaign-analytics/format";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  chip,
  chipVariant = "held",
  change,
  changeUnit = "%",
  lowerIsBetter = false,
  href,
}: KpiCardProps) {
  const improved = change != null && (lowerIsBetter ? change < 0 : change > 0);
  const body = (
    <Card
      variant="surface"
      className={cn("h-full", href && "transition-shadow hover:shadow-card")}
    >
      <CardContent className="space-y-2 p-4">
        <Small className="block text-ink/60">{label}</Small>
        <div className="flex items-end justify-between gap-2">
          <Heading as="p" size="subsection" className="text-2xl md:text-2xl">
            {value}
          </Heading>
          {chip && <Badge variant={chipVariant}>{chip}</Badge>}
        </div>
        {change != null && (
          <Small
            className={cn(
              "block font-medium",
              improved ? "text-forest" : "text-rust",
            )}
          >
            {signedChange(change, changeUnit)} vs last period
          </Small>
        )}
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
