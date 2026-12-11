import { loadSettingsProfile } from "@/lib/settings/load-settings-profile";
import { SettingsHeader } from "../components/settings-header";
import { SettingsLoadError } from "../components/settings-load-error";
import { SettingsShell } from "../components/settings-shell";
import { AccountSection } from "./account-section";

export default async function AccountSettingsPage() {
  const { profile, isOrganization } = await loadSettingsProfile();
  if (!profile) return <SettingsLoadError />;

  return (
    <SettingsShell
      isOrganization={isOrganization}
      isVerified={profile.is_verified}
      header={<SettingsHeader />}
    >
      <AccountSection email={profile.email} />
    </SettingsShell>
  );
}
