import { getOrganizationVerificationQueue } from "@/actions/admin/admin-organization-actions";
import { WorkspaceFrame } from "@/components/admin/workspace/workspace-frame";
import { Heading, P } from "@/components/marketing/Typography";
import { Card, CardContent } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { VerificationReviewClient } from "./verification-review-client";

export default async function OrganizationVerificationsPage() {
  const result = await getOrganizationVerificationQueue();

  return (
    <WorkspaceFrame className="space-y-6">
      <div>
        <Eyebrow>Organisations</Eyebrow>
        <Heading as="h1" size="subsection" className="mt-1 font-medium">
          Verification review
        </Heading>
        <P className="mt-1 text-ink/60 md:text-sm">
          Registration documents and director IDs from organisations. Reviews
          take about 2 working days.
        </P>
      </div>

      {result.success ? (
        <VerificationReviewClient initialSubmissions={result.submissions} />
      ) : (
        <Card>
          <CardContent className="p-6">
            <P className="text-rust md:text-sm">{result.error}</P>
          </CardContent>
        </Card>
      )}
    </WorkspaceFrame>
  );
}
