import { adminBreetReport } from "@/lib/payments/breet-report";
import {
  BreetReportTable,
  reportPage,
} from "@/components/payments/breet-report-table";

export const dynamic = "force-dynamic";
export default async function AdminCryptoPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const report = await adminBreetReport(reportPage((await searchParams).page));
  const health = report.health;
  const metrics = [
    ["Pending webhook events", health.pendingEvents],
    ["Events older than 30 minutes", health.overdueEvents],
    ["Flagged deposits", health.flagged],
    ["Historical settlement failure signals", health.failedSignals],
    ["Rejected or reversed payout attempts", report.withdrawalsNeedingReview],
    ["Unlinked deposits", health.unlinked],
    ["Stale pending deposits", health.staleDeposits],
  ];
  return (
    <div className="space-y-6 p-4 sm:p-6">
      <h1 className="font-fraunces text-3xl text-ink">Crypto operations</h1>
      <p className="text-sm text-ink/70">
        Monitor Breet deposits, settlement attempts and reconciliation. Failure
        signals are historical and may include resolved cases. Review payout
        attempts in Breet before taking action.
      </p>
      <section className="rounded-2xl border border-hairline bg-surface p-4">
        <h2 className="font-semibold text-ink">Reconciliation health</h2>
        <p className={health.unhealthy ? "text-rust" : "text-forest"}>
          {health.unhealthy ? "Needs attention" : "Healthy"}
        </p>
        <p className="text-sm text-ink/70">
          Last finish: {health.lastRun ?? "Not recorded"} ·{" "}
          {health.lastRunStatus} · {health.lastRunErrors} errors
        </p>
      </section>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-hairline bg-surface p-4"
          >
            <p className="text-sm text-ink/70">{label}</p>
            <p className="font-fraunces text-3xl text-ink">{value}</p>
          </div>
        ))}
      </div>
      <BreetReportTable admin report={report} path="/dashboard/admin/crypto" />
    </div>
  );
}
