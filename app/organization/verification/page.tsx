import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { getOrganizationVerification } from "@/actions/users/organization-actions";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { VerificationForm } from "@/components/organizations/VerificationForm";
import { VerificationIntro } from "@/components/organizations/VerificationIntro";

export default async function OrganizationVerificationPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const result = await getOrganizationVerification();

  return (
    <div className="min-h-screen w-full bg-cream">
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <VerificationIntro />

        {result.success ? (
          <VerificationForm
            verificationStatus={result.verificationStatus}
            submission={result.submission}
            canSubmit={result.canSubmit}
          />
        ) : (
          <CalloutBanner
            className="mt-8"
            variant="rust"
            title="Couldn't load your organisation"
            description={result.error}
          />
        )}
      </div>
    </div>
  );
}
