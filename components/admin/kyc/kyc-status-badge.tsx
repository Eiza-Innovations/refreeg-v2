import { Badge } from "@/components/ui/badge";
import type { KycStatus, KycStatusBadgeProps } from "@/types/kyc-types";

const statusConfig: Record<
  KycStatus,
  { label: string; variant: "pending" | "blue" | "verified" | "destructive" }
> = {
  pending: { label: "Needs review", variant: "pending" },
  in_progress: { label: "In progress", variant: "blue" },
  resubmitted: { label: "Resubmission requested", variant: "blue" },
  approved: { label: "Approved", variant: "verified" },
  rejected: { label: "Rejected", variant: "destructive" },
};

export function KycStatusBadge({ status }: KycStatusBadgeProps) {
  const config =
    status && Object.prototype.hasOwnProperty.call(statusConfig, status)
      ? statusConfig[status as KycStatus]
      : statusConfig.pending;
  return <Badge variant={config.variant}>{config.label}</Badge>;
}
