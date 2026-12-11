import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { getCachedProfile } from "@/lib/profile-cache";

/**
 * Sends signed-out visitors to sign-in, then loads the profile a settings page
 * needs. `profile` is null when it can't be loaded.
 */
export async function loadSettingsProfile() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin");

  const profile = await getCachedProfile(session.user.id).catch((error) => {
    console.error("Settings profile load failed:", error);
    return null;
  });

  return { profile, isOrganization: profile?.account_type === "organization" };
}
