import Link from "next/link";
import { formatNaira } from "@/components/giving/format";
import { BreetOrganizerTable } from "@/components/payments/breet-organizer-table";
import { BreetSummaryCards } from "@/components/payments/breet-summary-cards";
import { Heading, P } from "@/components/marketing/Typography";
import { organizerBreetReport } from "@/lib/payments/breet-organizer-report";
import { reportPage } from "@/lib/payments/breet-report";

export const dynamic = "force-dynamic";

export default async function CryptoDonationsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; cause?: string }>;
}) {
  const { page, cause } = await searchParams;
  const report = await organizerBreetReport(reportPage(page), cause);
  const { raised, paid, onTheWay } = report.summary;

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div>
        <Heading as="h1" size="block">
          Crypto donations
        </Heading>
        {report.cause && (
          <P className="mt-1 text-sm text-ink/60 md:text-sm">
            {report.cause.title} ·{" "}
            <Link
              href="/dashboard/causes/crypto"
              className="text-blue-accent underline"
            >
              All campaigns
            </Link>
          </P>
        )}
      </div>
      <BreetSummaryCards
        className="lg:grid-cols-3"
        items={[
          { label: "Raised in crypto", value: formatNaira(raised) },
          { label: "Paid to your bank", value: formatNaira(paid) },
          { label: "On the way", value: formatNaira(onTheWay) },
        ]}
      />
      <BreetOrganizerTable report={report} path="/dashboard/causes/crypto" />
    </div>
  );
}
