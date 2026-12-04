import { companyDocOptions } from "@/lib/options/organization.options";
import type { CompanyDocKeys } from "@/types/organization-types";

export const companyDocKeys = companyDocOptions.map(
  ({ field }) => `${field}Key` as const,
);

export const companyDocSelect = Object.fromEntries(
  [...companyDocKeys, "directorIdKeys"].map((key) => [key, true]),
) as Record<keyof CompanyDocKeys | "directorIdKeys", true>;

/** The company document columns of a submission, empty ones as null. */
export function pickCompanyDocKeys(
  source: Partial<CompanyDocKeys>,
): CompanyDocKeys {
  return Object.fromEntries(
    companyDocKeys.map((key) => [key, source[key] || null]),
  ) as CompanyDocKeys;
}
