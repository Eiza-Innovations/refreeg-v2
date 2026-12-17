import Link from "next/link";
import { redirect } from "next/navigation";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import { auth } from "@/lib/auth/auth";
import { getCachedProfile } from "@/lib/profile-cache";
import { BankDetailsForm } from "../settings/bank-details-form";
import { SettingsShell } from "../settings/components/settings-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";

export const metadata = { title: "Payouts" };

export default async function PayoutsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin");

  const profile = await getCachedProfile(session.user.id).catch(() => null);

  if (!profile) {
    return (
      <SettingsShell hideNav>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            We couldn&apos;t load your bank account. Please refresh the page.
          </AlertDescription>
        </Alert>
      </SettingsShell>
    );
  }

  const organization = await getOrganizationGate(session.user.id, "payout");

  return (
    <SettingsShell hideNav>
      {organization.block && (
        <CalloutBanner
          className="mb-6"
          variant="gold"
          title="Payout accounts open after verification"
          description={organization.block.message}
          action={
            <Link href="/dashboard/settings/kyc" className="underline">
              View verification
            </Link>
          }
        />
      )}
      <BankDetailsForm
        profile={{
          account_number: profile.account_number,
          bank_name: profile.bank_name,
          account_name: profile.account_name,
          sub_account_code: profile.sub_account_code,
          payout_country: profile.payout_country,
        }}
        user={{
          id: session.user.id,
          email: profile.email ?? session.user.email ?? "",
        }}
      />
    </SettingsShell>
  );
}
