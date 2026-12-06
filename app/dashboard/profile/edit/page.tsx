import { isProfileComplete } from "@/lib/users/profile-completeness";
import { Heading, Span } from "@/components/marketing/Typography";
import { ProfileLoadError } from "@/components/profile/private/profile-load-error";
import { ProfilePageFrame } from "@/components/profile/private/profile-page-frame";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { getCachedProfile } from "@/lib/profile-cache";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { ChevronRight } from "lucide-react";
import { EditProfileForm } from "@/components/profile/edit/edit-profile-form";
import { ProfileIncompleteToast } from "@/components/dashboard/profile-incomplete-toast";

export default async function EditProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin");
  const userId = session.user.id;

  const [profile, params] = await Promise.all([
    getCachedProfile(userId).catch((error: Error) => error),
    searchParams,
  ]);

  if (profile instanceof Error)
    return <ProfileLoadError error={profile.message} />;
  if (!profile) return <ProfileLoadError error="Profile not found" />;

  const isComplete = isProfileComplete(
    profile.full_name,
    profile.profile_photo,
  );
  const profileIncomplete =
    !isComplete || params.error === "profile_incomplete";

  return (
    <ProfilePageFrame>
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm">
        <Link
          href="/dashboard/profile"
          className="text-ink/60 transition-colors hover:text-ink"
        >
          Profile
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-ink/40" aria-hidden="true" />
        <Span className="font-semibold text-ink">Edit</Span>
      </nav>

      <Heading
        size="block"
        as="h1"
        className="font-fraunces text-3xl font-semibold tracking-tight text-ink sm:text-4xl"
      >
        Edit profile
      </Heading>

      {profileIncomplete ? (
        <>
          <ProfileIncompleteToast />
          <CalloutBanner
            variant="gold"
            title="Your profile is incomplete"
            description="Add your full name and a profile photo before you can list causes."
          />
        </>
      ) : null}

      <EditProfileForm profile={profile} />
    </ProfilePageFrame>
  );
}
