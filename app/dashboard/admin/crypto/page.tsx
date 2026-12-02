import { Prisma } from "@prisma/client";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { WorkspaceFrame } from "@/components/admin/workspace/workspace-frame";
import { BreetAdminOverview } from "@/components/payments/breet-admin-overview";
import { BreetAdminTable } from "@/components/payments/breet-admin-table";
import { Heading } from "@/components/marketing/Typography";
import { adminBreetReport, reportPage } from "@/lib/payments/breet-report";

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

  return (
    <WorkspaceFrame className="space-y-6">
      <Heading as="h1" size="block">
        Crypto
      </Heading>
      {report ? (
        <>
          <BreetAdminOverview report={report} />
          <BreetAdminTable report={report} path="/dashboard/admin/crypto" />
        </>
      ) : (
        <CalloutBanner
          variant="neutral"
          title="Crypto reporting is temporarily unavailable"
        />
      )}
    </WorkspaceFrame>
  );
}
