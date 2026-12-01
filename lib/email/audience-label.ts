import { formatDate } from "@/lib/format-date";
import { formatCurrency } from "@/lib/utils";
import { emailAudienceOptions } from "@/lib/options/email-audience.options";
import type {
  AudienceFilters,
  AudienceSpec,
} from "@/types/email-audience-types";

export const defaultAudienceSpec = (): AudienceSpec => ({
  base: "all_users",
  filters: {},
  excludeGroups: [],
  excludeEmails: [],
});

const labelOf = (value: string) =>
  emailAudienceOptions.find((option) => option.value === value)?.label ?? value;

/** The filters that are actually switched on, in the order they read best. */
function filterPhrases(filters: AudienceFilters) {
  const phrases: string[] = [];
  if (filters.location) phrases.push(`in ${filters.location}`);
  if (filters.joinedFrom && filters.joinedTo) {
    phrases.push(
      `who joined between ${formatDate(filters.joinedFrom)} and ${formatDate(filters.joinedTo)}`,
    );
  } else if (filters.joinedFrom) {
    phrases.push(`who joined from ${formatDate(filters.joinedFrom)}`);
  } else if (filters.joinedTo) {
    phrases.push(`who joined up to ${formatDate(filters.joinedTo)}`);
  }
  if (filters.lastDonatedWithinDays) {
    phrases.push(`who gave in the last ${filters.lastDonatedWithinDays} days`);
  }
  if (filters.minTotalDonated) {
    phrases.push(
      `who gave at least ${formatCurrency(filters.minTotalDonated)}`,
    );
  }
  if (filters.minDonationCount) {
    phrases.push(`with ${filters.minDonationCount}+ donations`);
  }
  const yesNo: [boolean | undefined, string, string][] = [
    [
      filters.hasActiveCampaign,
      "with a live campaign",
      "without a live campaign",
    ],
    [
      filters.startedPetition,
      "who started a petition",
      "who never started a petition",
    ],
    [
      filters.signedPetition,
      "who signed a petition",
      "who never signed a petition",
    ],
    [filters.hasWishlist, "with a wishlist", "without a wishlist"],
    [
      filters.gaveToWishlist,
      "who gave to a wishlist",
      "who never gave to a wishlist",
    ],
  ];
  for (const [value, yes, no] of yesNo) {
    if (value !== undefined) phrases.push(value ? yes : no);
  }
  if (filters.kyc) {
    const kyc = {
      approved: "who are identity verified",
      pending: "whose identity check is under review",
      rejected: "whose identity check was rejected",
      none: "who never submitted an identity check",
    };
    phrases.push(kyc[filters.kyc]);
  }
  return phrases;
}

/** Number of narrowing rules and exclusions in force, for badges. */
export const customizationCount = (spec: AudienceSpec) =>
  filterPhrases(spec.filters).length +
  spec.excludeGroups.length +
  (spec.excludeEmails.length ? 1 : 0);

/** One readable line, such as "Donors in Lagos, leaving out Campaign owners". */
export function describeAudience(spec: AudienceSpec) {
  const parts = [labelOf(spec.base), ...filterPhrases(spec.filters)];
  const left = [
    ...spec.excludeGroups.map(labelOf),
    ...(spec.excludeEmails.length
      ? [
          `${spec.excludeEmails.length} chosen address${spec.excludeEmails.length === 1 ? "" : "es"}`,
        ]
      : []),
  ];
  const sentence = parts.join(" ");
  return left.length
    ? `${sentence}, leaving out ${left.join(" and ")}`
    : sentence;
}
