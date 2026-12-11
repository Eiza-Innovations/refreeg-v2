import { SettingsHeader } from "./components/settings-header";
import { SettingsLoadError } from "./components/settings-load-error";
import { SettingsItem } from "./components/settings-item";
import { SettingsShell } from "./components/settings-shell";
import { AccountSection } from "./account/account-section";
import {
  closeAccountOption,
  visibleSettingsSections,
} from "@/lib/options/settings.options";
import { loadSettingsProfile } from "@/lib/settings/load-settings-profile";

export default async function SettingsPage() {
  const { profile, isOrganization } = await loadSettingsProfile();
  if (!profile) return <SettingsLoadError />;

  const sections = [
    ...visibleSettingsSections(isOrganization),
    closeAccountOption,
  ];

  // Wide screens open the first section; phones get the section list.
  return (
    <SettingsShell
      isOrganization={isOrganization}
      isVerified={profile.is_verified}
      header={<SettingsHeader />}
      phoneContent={
        <nav aria-label="Settings sections" className="space-y-2">
          {sections.map((item) => (
            <SettingsItem
              key={item.label}
              title={item.label}
              description={item.description}
              href={item.value}
              icon={<item.icon className="h-5 w-5" />}
              destructive={item === closeAccountOption}
            />
          ))}
        </nav>
      }
    >
      <AccountSection email={profile.email} />
    </SettingsShell>
  );
}
