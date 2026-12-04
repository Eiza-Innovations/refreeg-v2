"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { VerificationForm } from "@/app/organization/verification/verification-form";
import { Heading, P } from "@/components/marketing/Typography";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Card, CardContent } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";
import type { KycSettingsContentProps } from "@/types/kyc-types";
import { SettingsShell } from "../components/settings-shell";
import { KycTab } from "../kyc-tab";

export function KycSettingsContent({
  profile,
  initialKyc,
  initialError,
  orgVerification,
}: KycSettingsContentProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasShownToast = useRef(false);
  const isOrganization = profile?.account_type === "organization";

  useEffect(() => {
    if (hasShownToast.current) return;

    const errorParam = searchParams.get("error");

    if (isOrganization) {
      if (!errorParam) return;
      hasShownToast.current = true;
      if (errorParam === "org_viewer") {
        toast({
          title: "Viewers cannot create",
          description: "Ask an organisation admin to change your role.",
          variant: "destructive",
        });
      } else if (errorParam === "kyc_required") {
        toast({
          title: "Company Verification Required",
          description:
            "Upload your company documents and director IDs for manual review.",
          variant: "destructive",
        });
      } else if (errorParam === "kyc_pending") {
        toast({
          title: "Verification Under Review",
          description:
            "Your company documents are pending manual review (about 2 working days).",
        });
      } else if (errorParam === "kyc_rejected") {
        toast({
          title: "Verification Rejected",
          description:
            "Review the rejection note below and re-upload your documents.",
          variant: "destructive",
        });
      }
      return;
    }

    const kycStatus = initialKyc?.status;

    if (errorParam === "kyc_required") {
      hasShownToast.current = true;
      toast({
        title: "Verification required",
        description:
          "Complete your verification to list causes and access all features.",
        variant: "destructive",
        action: (
          <ToastAction
            altText="Start verification"
            onClick={() => router.push("/dashboard/settings/kyc-setup")}
          >
            Start verification
          </ToastAction>
        ),
      });
    } else if (kycStatus === "pending" || errorParam === "kyc_pending") {
      hasShownToast.current = true;
      toast({
        title: "Verification under review",
        description:
          "Your verification submission is pending review. We'll email you once approved.",
        variant: "default",
      });
    } else if (kycStatus === "rejected" || errorParam === "kyc_rejected") {
      hasShownToast.current = true;
      toast({
        title: "Verification not approved",
        description:
          "Your verification was not approved. Review the notes and try again.",
        variant: "destructive",
        action: (
          <ToastAction
            altText="Resubmit verification"
            onClick={() => router.push("/dashboard/settings/kyc-setup")}
          >
            Resubmit
          </ToastAction>
        ),
      });
    }
  }, [isOrganization, initialKyc?.status, searchParams, router]);

  if (!profile) {
    return (
      <SettingsShell>
        <CalloutBanner
          variant="rust"
          title="Couldn't load your profile"
          description="Refresh the page to try again."
        />
      </SettingsShell>
    );
  }

  if (isOrganization) {
    const approved = orgVerification?.verificationStatus === "approved";
    return (
      <SettingsShell
        isOrganization
        isVerified={profile.is_verified || approved}
      >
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
            <Card variant="surface" className="mt-6">
              <CardContent className="p-6">
                <P className="text-ink/70 md:text-sm">
                  {orgVerification?.error ||
                    "Complete your organisation setup in onboarding first."}
                </P>
              </CardContent>
            </Card>
          )}
        </div>
      </SettingsShell>
    );
  }

  return (
    <SettingsShell isVerified={profile.is_verified}>
      <KycTab
        profile={profile}
        initialKyc={initialKyc}
        initialError={initialError}
      />
    </SettingsShell>
  );
}
