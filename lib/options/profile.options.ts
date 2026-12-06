import type { Option } from "@/types/options";

export const genderOptions = [
  { label: "Male", value: "male" },
  { label: "Female", value: "female" },
  { label: "Other", value: "other" },
] as const satisfies readonly Option[];

export const profileGenderOptions = [
  ...genderOptions,
  { label: "Prefer not to say", value: "" },
] as const satisfies readonly Option[];

export const accountTypeOptions = [
  { label: "Individual giver", value: "individual" },
  { label: "Creator", value: "creator" },
  { label: "Non-profit", value: "non-profit" },
  { label: "Organisation", value: "organization" },
  { label: "Community", value: "community" },
  { label: "Developer", value: "developer" },
] as const satisfies readonly Option[];
