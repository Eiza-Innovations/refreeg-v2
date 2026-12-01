import type { Option } from "@/types/options";

/**
 * Tags an admin can type into an announcement, written as `{value}`. Each is
 * filled per recipient at send time. `audience` marks tags that only make
 * sense for one audience, so the editor can warn.
 */
export const emailMergeTagOptions = [
  { label: "First name", value: "first_name" },
  { label: "Full name", value: "full_name" },
  { label: "Email", value: "email" },
  { label: "Total donated", value: "total_donated" },
  { label: "Donation count", value: "donation_count" },
  { label: "Last donation date", value: "last_donation_date" },
  { label: "Campaign raised", value: "campaign_raised" },
  { label: "Petitions signed", value: "petitions_signed" },
] as const satisfies readonly Option[];

export type EmailMergeTag = (typeof emailMergeTagOptions)[number]["value"];

export const emailMergeTagValues: readonly string[] = emailMergeTagOptions.map(
  (option) => option.value,
);

/** Tags whose value is empty for most people outside the given audiences. */
export const mergeTagAudiences: Partial<
  Record<EmailMergeTag, readonly string[]>
> = {
  total_donated: ["donors"],
  donation_count: ["donors"],
  last_donation_date: ["donors"],
  campaign_raised: ["campaign_owners", "campaign_owners_verified"],
};
