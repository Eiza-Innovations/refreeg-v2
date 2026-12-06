import { verificationBannerClass } from "@/lib/profile-styles";
import { Span } from "@/components/marketing/Typography";

import { BadgeCheck } from "lucide-react";
import { CalloutBanner } from "@/components/ui/callout-banner";

import type { OrganizationVerificationCardData } from "@/types/profile-types";
import { VerificationAction } from "./verification-action";

export function OrganizationVerificationCard({
  organization,
}: {
  organization: OrganizationVerificationCardData;
}) {
  const status = organization.verificationStatus;

  if (status === "approved") {
    return (
      <CalloutBanner
        variant="forest"
        className={verificationBannerClass}
        title={
          <Span className="flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 shrink-0" />
            Organisation verified
          </Span>
        }
        description="Your organisation is verified. Workspace features that need it are unlocked."
        action={
          <VerificationAction href="/dashboard/settings/organization" verified>
            View details
          </VerificationAction>
        }
      />
    );
  }

  return (
    <CalloutBanner
      variant={status === "rejected" ? "rust" : "gold"}
      className={verificationBannerClass}
      title={
        status === "pending"
          ? "Organisation verification under review"
          : status === "rejected"
            ? "Organisation verification was not approved"
            : "Verify your organisation"
      }
      description={
        organization.note ||
        "Organisation verification unlocks payouts and workspace features. Manage it from your organisation settings."
      }
      action={
        <VerificationAction href="/dashboard/settings/organization">
          Organisation settings
        </VerificationAction>
      }
    />
  );
}
