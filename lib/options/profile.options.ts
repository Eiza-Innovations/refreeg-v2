import type { Option } from "@/types/options";

export const genderOptions = [
  { label: "Male", value: "male" },
  { label: "Female", value: "female" },
  { label: "Other", value: "other" },
] as const satisfies readonly Option[];

export const accountTypeLabels: Record<string, string> = {
  individual: "Individual giver",
  creator: "Creator",
  "non-profit": "Non-profit",
  organization: "Organisation",
  community: "Community",
  developer: "Developer",
};

export function accountTypeLabel(accountType?: string | null): string {
  if (!accountType) return accountTypeLabels.individual;
  return (
    accountTypeLabels[accountType] ??
    accountType.charAt(0).toUpperCase() + accountType.slice(1)
  );
}
