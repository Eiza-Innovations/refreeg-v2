import { SettingsHeader } from "./settings-header";
import { SettingsShell } from "./settings-shell";

export function SettingsLoadError() {
  return (
    <SettingsShell
      hideNav
      header={
        <SettingsHeader
          error
          message="We couldn't load your settings. Please refresh the page."
        />
      }
    />
  );
}
