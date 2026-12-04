"use client";

import { CalloutBanner } from "@/components/ui/callout-banner";
import { useOrganizationNotice } from "@/hooks/use-organization-notice";
import type { OrganizationVerificationSectionProps } from "@/types/kyc-types";
import { VerificationForm } from "./VerificationForm";
import { VerificationIntro } from "./VerificationIntro";

export function OrganizationVerificationSection({
  orgVerification,
}: OrganizationVerificationSectionProps) {
  useOrganizationNotice();

  return (
    <div>
      <VerificationIntro />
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
