import { formatNaira } from "@/components/giving/format";
import { Badge } from "@/components/ui/badge";
import { P, Small } from "@/components/marketing/Typography";
import { BreetSummaryCards } from "@/components/payments/breet-summary-cards";
import { formatRelativeTime } from "@/lib/format-date";
import { formatUsdt } from "@/lib/payments/breet-format";
import type { BreetAdminOverviewProps } from "@/types/breet-report-types";

export function BreetAdminOverview({ report }: BreetAdminOverviewProps) {
  const { health, summary, withdrawalsNeedingReview } = report;
  const attention = [
    ["Stuck webhooks", health.overdueEvents],
    ["Queued webhooks", health.pendingEvents],
    ["Flagged deposits", health.flagged],
    ["Failed payouts", health.failedSignals],
    ["Rejected payouts", withdrawalsNeedingReview],
    ["Unlinked deposits", health.unlinked],
    ["Stale deposits", health.staleDeposits],
  ] as const;
  const open = attention.filter(([, count]) => count > 0);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={health.unhealthy ? "critical" : "forest"}>
          {health.unhealthy ? "Needs attention" : "Healthy"}
        </Badge>
        {report.environment === "sandbox" && (
          <Badge variant="gold">Sandbox</Badge>
        )}
        <Small className="text-ink/60">
          Reconciled {formatRelativeTime(health.lastRun)}
          {health.lastRunErrors > 0 ? ` · ${health.lastRunErrors} errors` : ""}
        </Small>
      </div>

      {summary && (
        <BreetSummaryCards
          items={[
            {
              label: "Received",
              value: `${formatUsdt(summary.receivedUsdt)} USDT`,
            },
            {
              label: "Credited to campaigns",
              value: formatNaira(summary.credited),
            },
            {
              label: "Fees charged",
              value: formatNaira(Math.max(0, summary.gross - summary.credited)),
            },
            { label: "Paid to banks", value: formatNaira(summary.paid) },
          ]}
        />
      )}

      {open.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {open.map(([label, count]) => (
            <Badge key={label} variant="critical">
              {label} · {count}
            </Badge>
          ))}
        </div>
      )}
      {!summary && (
        <P className="text-sm text-ink/60 md:text-sm">Totals unavailable.</P>
      )}
    </>
  );
}
