import Link from "next/link";
import { CalloutBanner } from "@/components/ui/callout-banner";
import type { VerificationStatusBannerProps } from "@/types/organization-types";

/** Shown instead of the upload form when there is nothing to submit. */
export function VerificationStatusBanner({
  verificationStatus,
  canSubmit,
  redirectTo,
}: VerificationStatusBannerProps) {
  if (verificationStatus === "approved") {
    return (
      <CalloutBanner
        className="mt-8"
        variant="lime"
        title="This organisation is verified."
        description="Campaigns, petitions and payout accounts are unlocked."
        action={
          <Link href="/dashboard" className="font-medium underline">
            Go to dashboard
          </Link>
        }
      />
    );
  }

  if (verificationStatus === "pending") {
    return (
      <CalloutBanner
        className="mt-8"
        variant="gold"
        title="Your documents are under review."
        description="Manual verification takes about 2 working days. We will email you when the review is done."
        action={
          <Link href={redirectTo} className="font-medium underline">
            {redirectTo === "/onboarding"
              ? "Back to setup checklist"
              : "Refresh status"}
          </Link>
        }
      />
    );
  }

  if (!canSubmit) {
    return (
      <CalloutBanner
        className="mt-8"
        variant="gold"
        title="Your organisation is not verified yet."
        description="Ask an organisation owner or admin to submit the company documents."
      />
    );
  }

  return null;
}
