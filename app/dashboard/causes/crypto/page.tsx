import { organizerBreetReport, reportPage } from "@/lib/payments/breet-report";
import { BreetReportTable } from "@/components/payments/breet-report-table";
import { Heading, P } from "@/components/marketing/Typography";
export const dynamic = "force-dynamic";
export default async function CryptoSettlementsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const report = await organizerBreetReport(
    reportPage((await searchParams).page),
  );
  return (
    <div className="space-y-6 p-4 sm:p-6">
      <Heading as="h1" size="block">
        Crypto donations
      </Heading>
      <P className="text-sm text-ink/70">
        Track your crypto donations and payments to your saved bank account.
      </P>
      <BreetReportTable report={report} path="/dashboard/causes/crypto" />
    </div>
  );
}
