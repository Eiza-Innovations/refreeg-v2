import { Prisma } from "@prisma/client";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { WorkspaceFrame } from "@/components/admin/workspace/workspace-frame";
import { adminBreetReport, reportPage } from "@/lib/payments/breet-report";
import { BreetReportTable } from "@/components/payments/breet-report-table";
import { Heading, P } from "@/components/marketing/Typography";
export const dynamic = "force-dynamic";
export default async function AdminCryptoPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const report = await adminBreetReport(
    reportPage((await searchParams).page),
  ).catch((error: unknown) => {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      !["P2021", "P2022"].includes(error.code)
    )
      throw error;
    console.error("Breet report schema unavailable:", error);
    return null;
  });

  if (!report) {
    return (
      <WorkspaceFrame className="space-y-6">
        <Heading as="h1" size="block">
          Crypto operations
        </Heading>
        <CalloutBanner
          variant="neutral"
          title="Crypto reporting is temporarily unavailable"
        />
      </WorkspaceFrame>
    );
  }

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
    <WorkspaceFrame className="space-y-6">
      <Heading as="h1" size="block">
        Crypto operations
      </Heading>
      <P className="text-sm text-ink/70">
        Monitor Breet deposits, settlement attempts and reconciliation. Failure
        signals are historical and may include resolved cases. Review payout
        attempts in Breet before taking action.
      </P>
      <section className="rounded-2xl border border-hairline bg-surface p-4">
        <Heading as="h2" size="panel">
          Reconciliation health
        </Heading>
        <P className={health.unhealthy ? "text-rust" : "text-forest"}>
          {health.unhealthy ? "Needs attention" : "Healthy"}
        </P>
        <P className="text-sm text-ink/70">
          Last finish: {health.lastRun ?? "Not recorded"} ·{" "}
          {health.lastRunStatus} · {health.lastRunErrors} errors
        </P>
      </section>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-hairline bg-surface p-4"
          >
            <P className="text-sm text-ink/70">{label}</P>
            <P className="font-fraunces text-3xl text-ink">{value}</P>
          </div>
        ))}
      </div>
      <BreetReportTable admin report={report} path="/dashboard/admin/crypto" />
    </WorkspaceFrame>
  );
}
