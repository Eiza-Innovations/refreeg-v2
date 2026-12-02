import { formatDate } from "@/lib/format-date";
import { formatCurrency } from "@/lib/utils";
import { emailAudienceOptions } from "@/lib/options/email-audience.options";
import {
  booleanFilterOptions,
  booleanFilterPhrases,
  kycPhrases,
} from "@/lib/options/email-audience-filter.options";
import type {
  AudienceFilters,
  AudienceSpec,
} from "@/types/email-audience-types";

export const defaultAudienceSpec = (): AudienceSpec => ({
  base: "all_users",
  includeEmails: [],
  filters: {},
  excludeGroups: [],
  excludeEmails: [],
});

/** The name admins see for a base group, such as "Campaign owners". */
export const audienceLabel = (value: string) =>
  emailAudienceOptions.find((option) => option.value === value)?.label ?? value;

function joinedPhrase({ joinedFrom, joinedTo }: AudienceFilters) {
  if (joinedFrom && joinedTo) {
    return `who joined between ${formatDate(joinedFrom)} and ${formatDate(joinedTo)}`;
  }
  if (joinedFrom) return `who joined from ${formatDate(joinedFrom)}`;
  if (joinedTo) return `who joined up to ${formatDate(joinedTo)}`;
  return null;
}

/** The filters that are actually switched on, in the order they read best. */
function filterPhrases(filters: AudienceFilters) {
  const phrases = [
    filters.location && `in ${filters.location}`,
    joinedPhrase(filters),
    filters.lastDonatedWithinDays &&
      `who gave in the last ${filters.lastDonatedWithinDays} days`,
    filters.minTotalDonated &&
      `who gave at least ${formatCurrency(filters.minTotalDonated)}`,
    filters.minDonationCount && `with ${filters.minDonationCount}+ donations`,
    ...booleanFilterOptions.map(({ value }) => {
      const wanted = filters[value];
      if (wanted === undefined) return null;
      return booleanFilterPhrases[value][wanted ? "yes" : "no"];
    }),
    filters.kyc && kycPhrases[filters.kyc],
  ];
  return phrases.filter((phrase): phrase is string => Boolean(phrase));
}

/** Number of narrowing rules and exclusions in force, for badges. */
export const customizationCount = (spec: AudienceSpec) =>
  filterPhrases(spec.filters).length +
  spec.excludeGroups.length +
  (spec.excludeEmails.length ? 1 : 0);

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** One readable line, such as "Donors in Lagos, leaving out Campaign owners". */
export function describeAudience(spec: AudienceSpec) {
  const base =
    spec.base === "specific_people"
      ? `a list of ${plural(spec.includeEmails.length, "address", "addresses")}`
      : audienceLabel(spec.base);
  const sentence = [base, ...filterPhrases(spec.filters)].join(" ");
  const left = [
    ...spec.excludeGroups.map(audienceLabel),
    ...(spec.excludeEmails.length
      ? [
          `${plural(spec.excludeEmails.length, "chosen address", "chosen addresses")}`,
        ]
      : []),
  ];
  return left.length
    ? `${sentence}, leaving out ${left.join(" and ")}`
    : sentence;
}
