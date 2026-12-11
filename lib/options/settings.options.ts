import { Bell, Building2, Lock, Shield, Trash2 } from "lucide-react";
import type { SettingsNavOption } from "@/types/settings-types";

export const settingsRootHref = "/dashboard/settings";

const accountHref = `${settingsRootHref}/account`;

/** Settings sections in nav order. The first one is what the settings landing page opens. */
const settingsNavOptions = [
  {
    label: "Security",
    value: accountHref,
    description: "Email, password and account security",
    icon: Lock,
  },
  {
    label: "Notifications",
    value: `${settingsRootHref}/notifications`,
    description: "Configure your notification preferences",
    icon: Bell,
  },
  {
    label: "Organization",
    value: `${settingsRootHref}/organization`,
    description:
      "Manage workspace details, branding, preferences, and team access",
    icon: Building2,
    orgOnly: true,
  },
  {
    label: "Verification",
    value: `${settingsRootHref}/kyc`,
    description: "Complete identity verification to list causes",
    icon: Shield,
    verification: true,
  },
] as const satisfies readonly SettingsNavOption[];

export const closeAccountOption = {
  label: "Close account",
  value: accountHref,
  description: "Permanently delete your account",
  icon: Trash2,
} as const satisfies SettingsNavOption;

/** Sections this account can open, in nav order. */
export const visibleSettingsSections = (isOrganization?: boolean) =>
  settingsNavOptions.filter((item) => !("orgOnly" in item) || isOrganization);
