import { ProfileLoadError } from "@/components/profile/private/profile-load-error";
import { ProfilePageFrame } from "@/components/profile/private/profile-page-frame";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { getCachedProfile } from "@/lib/profile-cache";
import { getOrganizationVerification } from "@/actions/users/organization-actions";
import { getVerificationStatus } from "@/actions/users/kyc-actions";
import {
  getPetitionsSignedCount,
  getUserDonorGivingStats,
} from "@/actions/users/dashboard-actions";
import { formatNaira } from "@/components/giving/format";
import { deriveShortDisplayName } from "@/lib/users/display-name";
import { ProfileOverviewHeader } from "@/components/profile/private/profile-overview-header";
import { ActivityStats } from "@/components/profile/private/activity-stats";
import { PersonalDetailsCard } from "@/components/profile/private/personal-details-card";
import { VerificationCard } from "@/components/profile/private/verification-card";
import { InterestsCard } from "@/components/profile/private/interests-card";
import { ContactCard } from "@/components/profile/private/contact-card";
import { GivingAppearanceCard } from "@/components/profile/private/giving-appearance-card";
import type { ActivityStat } from "@/types/profile-types";

export default async function ProfileOverviewPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin");
  const userId = session.user.id;

  const profile = await getCachedProfile(userId).catch((error: Error) => error);
  if (profile instanceof Error)
    return <ProfileLoadError error={profile.message} />;
  if (!profile) return <ProfileLoadError error="Profile not found" />;

  const isOrganization = profile.account_type === "organization";
  const [givingResult, petitionsResult, kycResult, orgResult] =
    await Promise.allSettled([
      getUserDonorGivingStats(userId, session.user.email),
      getPetitionsSignedCount(userId),
      isOrganization
        ? Promise.resolve(null)
        : getVerificationStatus(userId).then((result) => result.status),
      isOrganization ? getOrganizationVerification() : null,
    ]);

  const giving =
    givingResult.status === "fulfilled" ? givingResult.value : null;
  const petitionsSigned =
    petitionsResult.status === "fulfilled" ? petitionsResult.value : null;
  const kyc = kycResult.status === "fulfilled" ? kycResult.value : null;
  const orgVerification =
    orgResult.status === "fulfilled" ? orgResult.value : null;
  const givingError =
    givingResult.status === "rejected"
      ? givingResult.reason.message
      : undefined;
  const petitionsError =
    petitionsResult.status === "rejected"
      ? petitionsResult.reason.message
      : undefined;

  const stats: ActivityStat[] = [
    {
      label: "Campaigns backed",
      value: String(giving?.campaignsBacked ?? 0),
      error: givingError,
    },
    {
      label: "Total amount given",
      isAmount: true,
      value: formatNaira(giving?.givenSoFar ?? 0),
      error: givingError,
    },
    {
      label: "Petitions signed",
      value: String(petitionsSigned ?? 0),
      error: petitionsError,
    },
  ];

  return (
    <ProfilePageFrame>
      <ProfileOverviewHeader
        fullName={profile.full_name ?? ""}
        profilePhoto={profile.profile_photo}
        isVerified={!!profile.is_verified}
        accountType={profile.account_type}
        location={profile.location}
        createdAt={profile.created_at}
        username={profile.username}
      />

      <ActivityStats stats={stats} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <PersonalDetailsCard
            fullName={profile.full_name}
            displayName={
              profile.display_name ||
              deriveShortDisplayName(profile.full_name, "")
            }
            username={profile.username}
            gender={profile.gender}
            accountType={profile.account_type}
            location={profile.location}
          />
          <GivingAppearanceCard profile={profile} />
        </div>

        <div className="min-w-0 space-y-4">
          <VerificationCard
            kyc={
              kyc
                ? {
                    status: kyc.status,
                    notes: kyc.verification_notes ?? null,
                  }
                : null
            }
            organization={{
              verificationStatus:
                orgVerification?.success === true
                  ? orgVerification.verificationStatus
                  : null,
              note:
                orgVerification?.success === true
                  ? (orgVerification.submission?.note ?? null)
                  : null,
            }}
          />
          <InterestsCard profile={profile} />
          <ContactCard email={profile.email} phone={profile.phone} />
        </div>
      </div>
    </ProfilePageFrame>
  );
}
