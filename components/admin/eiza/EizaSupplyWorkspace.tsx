"use client";

import { WorkspacePageHeader } from "@/components/admin/workspace/WorkspacePageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { FieldError } from "@/components/ui/field-error";
import { RequestSupplyDialog } from "@/components/admin/eiza/request-supply-dialog";
import { SupplyApprovalBanner } from "@/components/admin/eiza/SupplyApprovalBanner";
import { SupplyChangesTable } from "@/components/admin/eiza/SupplyChangesTable";
import { CoinDot } from "@/components/admin/eiza/CoinDot";
import { MetricCards } from "@/components/admin/workspace/metric-cards";
import { formatCoins } from "@/lib/rewards/eiza-supply-math";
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
          <MetricCards
            metrics={[
              {
                label: "Total supply",
                value: snapshot.overview.totalSupply,
                note: `Cap ${formatCoins(snapshot.overview.cap)}`,
              },
              {
                label: "In circulation",
                value: snapshot.overview.inCirculation,
                note: `Held by ${formatCoins(snapshot.overview.holders)} users`,
              },
              {
                label: "Treasury",
                value: snapshot.overview.treasury,
                note: "Unissued rewards",
              },
              {
                label: "Burned to date",
                value: snapshot.overview.burnedToDate,
                note: "Since launch",
              },
            ].map((metric) => ({
              ...metric,
              value: formatCoins(metric.value),
              icon: <CoinDot />,
            }))}
          />
          <SupplyChangesTable changes={snapshot.changes} />
        </>
      )}
    </div>
  );
}
