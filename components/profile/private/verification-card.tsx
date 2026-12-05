import Link from "next/link";
import { ArrowRight, BadgeCheck, Shield } from "lucide-react";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Badge } from "@/components/ui/badge";
import type { KycStatus } from "@/types/kyc-types";
import { kycStatusMeta } from "@/app/dashboard/settings/kyc/kyc-status-meta";
import type {
  OrganizationVerificationCardData,
  VerificationCardData,
} from "@/components/profile/profile-types";

interface VerificationCardProps {
  kyc: VerificationCardData;
  organization: OrganizationVerificationCardData;
}

const verificationBannerClass = "flex-col items-start gap-3";

interface VerificationActionProps {
  href: string;
  children: React.ReactNode;
  verified?: boolean;
}

function VerificationAction({
  href,
  children,
  verified = false,
}: VerificationActionProps) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-1.5 self-start text-sm font-semibold underline-offset-2 hover:underline ${
        verified ? "text-forest" : "text-ink"
      }`}
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
    </Link>
  );
}

function individualKycCard(kyc: NonNullable<VerificationCardData>) {
  const meta = kycStatusMeta[kyc.status as KycStatus];

  if (kyc.status === "approved") {
    return (
      <CalloutBanner
        variant="forest"
        className={verificationBannerClass}
        title={
          <span className="flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 shrink-0" />
            Identity verified
          </span>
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

function organizationVerificationCard(
  organization: OrganizationVerificationCardData,
) {
  const status = organization.verificationStatus;

  if (status === "approved") {
    return (
      <CalloutBanner
        variant="forest"
        className={verificationBannerClass}
        title={
          <span className="flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 shrink-0" />
            Organisation verified
          </span>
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

export function VerificationCard({ kyc, organization }: VerificationCardProps) {
  const hasOrganizationVerification = Boolean(
    organization.verificationStatus || organization.note,
  );

  return (
    <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
      <Eyebrow className="flex items-center gap-2 text-ink/45">
        <Shield className="h-3.5 w-3.5 shrink-0" />
        Identity verification
      </Eyebrow>

      <div className="mt-4">
        {hasOrganizationVerification ? (
          organizationVerificationCard(organization)
        ) : kyc ? (
          individualKycCard(kyc)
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
    </div>
  );
}
