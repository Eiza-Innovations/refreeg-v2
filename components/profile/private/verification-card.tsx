import { verificationBannerClass } from "@/lib/profile-styles";
import { profileCardClass } from "@/lib/profile-styles";
import { Card } from "@/components/ui/card";
import { OrganizationVerificationCard } from "./organization-verification-card";
import { IndividualKycCard } from "./individual-kyc-card";
import { VerificationAction } from "./verification-action";
import type { VerificationCardProps } from "@/types/profile-types";

import { Shield } from "lucide-react";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Badge } from "@/components/ui/badge";

export function VerificationCard({ kyc, organization }: VerificationCardProps) {
  const hasOrganizationVerification = Boolean(
    organization.verificationStatus || organization.note,
  );

  return (
    <Card variant="surface" className={profileCardClass}>
      <Eyebrow className="flex items-center gap-2 text-ink/45">
        <Shield className="h-3.5 w-3.5 shrink-0" />
        Identity verification
      </Eyebrow>

      <div className="mt-4">
        {hasOrganizationVerification ? (
          <OrganizationVerificationCard organization={organization} />
        ) : kyc ? (
          <IndividualKycCard kyc={kyc} />
        ) : (
          <CalloutBanner
            variant="gold"
            className={verificationBannerClass}
            title="Verify your identity"
            description="Verification unlocks campaign creation, petitions, wishlists, and withdrawals for your account."
            action={
              <VerificationAction href="/dashboard/settings/kyc-setup">
                Start verification
              </VerificationAction>
            }
          />
        )}
      </div>

      {!kyc && !hasOrganizationVerification && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge variant="pending">Not verified</Badge>
        </div>
      )}
    </Card>
  );
}
