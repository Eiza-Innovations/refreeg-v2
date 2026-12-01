import { organizerBreetReport } from "@/lib/payments/breet-report";
import {
  BreetReportTable,
  reportPage,
} from "@/components/payments/breet-report-table";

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
      <h1 className="font-fraunces text-3xl text-ink">Crypto settlements</h1>
      <p className="text-sm text-ink/70">
        Track USDT donations linked to your verified beneficiary account. A
        received donation does not guarantee a completed bank payout.
      </p>
      <BreetReportTable report={report} path="/dashboard/causes/crypto" />
    </div>
  );
}
