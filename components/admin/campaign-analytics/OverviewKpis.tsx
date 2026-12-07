import type { OverviewKpisProps } from "@/types/campaign-analytics-props-types";
import { Skeleton } from "@/components/ui/skeleton";
import { KpiCard } from "@/components/admin/campaign-analytics/KpiCard";
import {
  formatNairaCompact,
  percentChange,
  signedChange,
} from "@/lib/campaign-analytics/format";
import type { Kpi } from "@/types/campaign-analytics-types";

const BASE = "/dashboard/admin/campaign-analytics";

const show = (kpi: Kpi, format: (value: number) => string) =>
  kpi.value == null ? "—" : format(kpi.value);

export function OverviewKpis({ data, compare }: OverviewKpisProps) {
  if (!data) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
    );
  }

  const changeOf = (kpi: Kpi) =>
    compare ? percentChange(kpi.value, kpi.previous) : undefined;
  const differenceOf = ({ value, previous }: Kpi) =>
    compare && value != null && previous != null ? value - previous : null;
  const { successRate, daysToGoal } = data;
  const daysDifference = differenceOf(daysToGoal);
  const daysDelta = daysDifference == null ? null : Math.round(daysDifference);
  const daysChip =
    daysDelta == null ? "median" : `${signedChange(daysDelta, "")} days`;

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        label="Success rate"
        value={show(data.successRate, (value) => `${Math.round(value)}%`)}
        chip="reached goal"
        chipVariant="forest"
        // Two percentages differ by points, not by a percentage of each other.
        change={differenceOf(successRate)}
        changeUnit=" pts"
      />
      <KpiCard
        label="Funding velocity"
        value={show(
          data.velocityPerDay,
          (value) => `${formatNairaCompact(value)}/day`,
        )}
        chip="median"
        chipVariant="blue"
        change={changeOf(data.velocityPerDay)}
        href={`${BASE}/velocity`}
      />
      <KpiCard
        label="Time to goal"
        value={show(daysToGoal, (value) => `${Math.round(value)} days`)}
        chip={daysChip}
        chipVariant={daysDelta != null && daysDelta > 0 ? "critical" : "forest"}
      />
      <KpiCard
        label="High fraud risk"
        value={String(data.highRiskCount)}
        chip="campaigns"
        chipVariant="critical"
        href={`${BASE}/fraud-risk`}
      />
    </div>
  );
}
