import { kycStatusTabs } from "@/lib/options/kyc-review.options";
import type { KycQueueTab } from "@/types/kyc-types";

export const kycQueueCacheTag = "kyc-review-queue";

const idTypeLabels: Record<string, string> = {
  national_id: "NIN",
  nin: "NIN",
  nin_slip: "NIN slip",
  voters_card: "Voter's card",
  drivers_license: "Driver's licence",
  passport: "Passport",
  bvn: "BVN",
  cac: "CAC document",
  didit: "Didit session",
};

export const formatIdTypeLabel = (raw: string | null | undefined): string => {
  if (!raw) return "ID document";
  const key = raw.toLowerCase();
  if (idTypeLabels[key]) return idTypeLabels[key];
  return raw.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
};

/**
 * Which queue tab a status belongs to. Anything that is not approved,
 * rejected, in progress or resubmitted counts as needing review, so a record
 * with an unexpected status is never invisible. Superseded sessions are hidden.
 */
export function kycTabForStatus(status: string): KycQueueTab | null {
  if (status === "abandoned") return null;
  return (
    kycStatusTabs.find((tab) =>
      (tab.statuses as readonly string[]).includes(status),
    )?.value ?? "needs-review"
  );
}

export const statusInTab = (status: string, tab: KycQueueTab): boolean =>
  kycTabForStatus(status) === tab;

export function initials(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}
