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
    getCachedProfile(userId).catch(() => null),
    searchParams,
  ]);

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
        <p className="text-sm text-ink/60">
          Couldn&apos;t load your profile. Refresh the page to try again.
        </p>
      </div>
    );
  }

  const isComplete = !!profile.full_name?.trim() && !!profile.profile_photo;
  const profileIncomplete =
    !isComplete || params.error === "profile_incomplete";

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm">
        <Link
          href="/dashboard/profile"
          className="text-ink/60 transition-colors hover:text-ink"
        >
          Profile
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-ink/40" aria-hidden="true" />
        <span className="font-semibold text-ink">Edit</span>
      </nav>

      <h1 className="font-fraunces text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        Edit profile
      </h1>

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
    </div>
  );
}
