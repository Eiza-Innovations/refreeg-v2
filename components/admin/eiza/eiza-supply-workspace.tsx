"use client";

import { WorkspacePageHeader } from "@/components/admin/workspace/WorkspacePageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { FieldError } from "@/components/ui/field-error";
import { RequestSupplyDialog } from "@/components/admin/eiza/request-supply-dialog";
import { SupplyApprovalBanner } from "@/components/admin/eiza/supply-approval-banner";
import { SupplyChangesTable } from "@/components/admin/eiza/supply-changes-table";
import { SupplyStatCards } from "@/components/admin/eiza/supply-stat-cards";
import { useEizaSupply } from "@/hooks/use-eiza-supply";

export function EizaSupplyWorkspace() {
  const { snapshot, awaitingViewer, error, isLoading } = useEizaSupply();

  return (
    <div className="space-y-6">
      <WorkspacePageHeader
        title="EIZA coins"
        subtitle="Coins earned for giving, signing, volunteering and completing bounties, and what people redeem them for."
        actions={
          snapshot?.canAct && (
            <>
              <RequestSupplyDialog action="burn" snapshot={snapshot} />
              <RequestSupplyDialog action="mint" snapshot={snapshot} />
            </>
          )
        }
      />
      <FieldError message={error} />
      {isLoading && (
        <Skeleton className="h-64 w-full rounded-2xl bg-ink/[0.06]" />
      )}
      {snapshot && (
        <>
          {awaitingViewer.map((change) => (
            <SupplyApprovalBanner
              key={change.id}
              change={change}
              overview={snapshot.overview}
            />
          ))}
          <SupplyStatCards overview={snapshot.overview} />
          <SupplyChangesTable changes={snapshot.changes} />
        </>
      )}
    </div>
  );
}
