import { loadSettingsProfile } from "@/lib/settings/load-settings-profile";
import { NotificationsForm } from "../notifications-form";
import { SettingsShell } from "../components/settings-shell";

export default async function NotificationsSettingsPage() {
  const { profile, isOrganization } = await loadSettingsProfile();

  return (
    <SettingsShell
      isOrganization={isOrganization}
      isVerified={profile?.is_verified}
    >
      <NotificationsForm />
    </SettingsShell>
  );
}
