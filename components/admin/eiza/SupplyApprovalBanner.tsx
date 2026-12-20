"use client";

import { Clock } from "lucide-react";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { ApproveSupplyDialog } from "@/components/admin/eiza/approve-supply-dialog";
import { RejectSupplyDialog } from "@/components/admin/eiza/reject-supply-dialog";
import {
  formatCoins,
  previewSupplyChange,
} from "@/lib/rewards/eiza-supply-math";
import type { SupplyApprovalBannerProps } from "@/types/eiza-supply-types";

/** One banner per request the viewer was named second approver on. */
export function SupplyApprovalBanner({
  change,
  overview,
}: SupplyApprovalBannerProps) {
  const { totalAfter } = previewSupplyChange(
    overview,
    change.action,
    change.amount,
  );

  return (
    <CalloutBanner
      variant="gold"
      icon={<Clock className="mt-0.5 h-4 w-4 shrink-0" />}
      title={`${change.requestedBy} asked to ${change.action} ${formatCoins(change.amount)} EIZA`}
      description={`Reason: ${change.reason} · supply would become ${formatCoins(totalAfter)}`}
      action={
        <div className="flex shrink-0 gap-2">
          <RejectSupplyDialog change={change} />
          <ApproveSupplyDialog change={change} />
        </div>
      }
    />
  );
}
