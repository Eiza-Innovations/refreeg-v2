import { companyDocOptions } from "@/lib/options/organization.options";
import type { CompanyDocKeys } from "@/types/organization-types";

export const companyDocKeys = companyDocOptions.map(
  ({ field }) => `${field}Key` as const,
);

export const companyDocSelect = {
  registrationDocKey: true,
  statusReportDocKey: true,
  memartDocKey: true,
  scumlDocKey: true,
  tinDocKey: true,
  addressProofDocKey: true,
  directorIdKeys: true,
} satisfies Record<keyof CompanyDocKeys | "directorIdKeys", true>;

/** The company document columns of a submission, empty ones as null. */
export function pickCompanyDocKeys(
  source: Partial<CompanyDocKeys>,
): CompanyDocKeys {
  return Object.fromEntries(
    companyDocKeys.map((key) => [key, source[key] || null]),
  ) as CompanyDocKeys;
}
