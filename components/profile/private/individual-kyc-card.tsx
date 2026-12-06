import { verificationBannerClass } from "@/lib/profile-styles";
import { Span } from "@/components/marketing/Typography";

import { BadgeCheck } from "lucide-react";
import { CalloutBanner } from "@/components/ui/callout-banner";

import { kycStatusMeta } from "@/lib/kyc-status-meta";
import type { VerificationCardData } from "@/types/profile-types";
import { VerificationAction } from "./verification-action";

export function IndividualKycCard({
  kyc,
}: {
  kyc: NonNullable<VerificationCardData>;
}) {
  const meta = kycStatusMeta[kyc.status];

  if (kyc.status === "approved") {
    return (
      <CalloutBanner
        variant="forest"
        className={verificationBannerClass}
        title={
          <Span className="flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 shrink-0" />
            Identity verified
          </Span>
        }
        description="You can create campaigns, petitions and wishlists."
        action={
          <VerificationAction href="/dashboard/settings/kyc" verified>
            View details
          </VerificationAction>
        }
      />
    );
  }

  return (
    <CalloutBanner
      variant={meta.callout.variant}
      className={verificationBannerClass}
      title={meta.callout.title}
      description={kyc.notes || meta.callout.description}
      action={
        meta.ctaLabel ? (
          <VerificationAction href="/dashboard/settings/kyc-setup">
            {meta.ctaLabel}
          </VerificationAction>
        ) : null
      }
    />
  );
}
