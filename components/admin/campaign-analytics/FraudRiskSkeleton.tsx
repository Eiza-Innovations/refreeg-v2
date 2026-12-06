import { SkeletonKpiGrid } from "./SkeletonKpiGrid";
import { SkeletonTableCard } from "./SkeletonTableCard";

export function FraudRiskSkeleton() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Loading fraud risk indicators"
    >
      <SkeletonKpiGrid />
      <SkeletonTableCard columns={4} rows={10} />
    </div>
  );
}
