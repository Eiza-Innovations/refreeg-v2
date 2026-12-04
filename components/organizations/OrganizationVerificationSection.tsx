"use client";

import { Heading, P } from "@/components/marketing/Typography";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Eyebrow } from "@/components/ui/eyebrow";
import { useOrganizationNotice } from "@/hooks/use-organization-notice";
import type { OrganizationVerificationSectionProps } from "@/types/kyc-types";
import { VerificationForm } from "./VerificationForm";

export function OrganizationVerificationSection({
  orgVerification,
}: OrganizationVerificationSectionProps) {
  useOrganizationNotice();

  return (
    <div>
      <Eyebrow>Organisation verification</Eyebrow>
      <Heading as="h1" size="subsection" className="mt-1 font-semibold">
        Company &amp; Director KYC
      </Heading>
      <P className="mt-2 text-ink/70 md:text-sm">
        Submit your CAC documents and director IDs for manual review and
        approval (about 2 working days).
      </P>
      {orgVerification?.success && orgVerification.verificationStatus ? (
        <VerificationForm
          verificationStatus={orgVerification.verificationStatus}
          submission={orgVerification.submission}
          canSubmit={orgVerification.canSubmit}
          redirectTo="/dashboard/settings/kyc"
        />
      ) : (
        <CalloutBanner
          className="mt-6"
          variant="neutral"
          title="Organisation setup incomplete"
          description={
            orgVerification?.error ||
            "Complete your organisation setup in onboarding first."
          }
        />
      )}
    </div>
  );
}
