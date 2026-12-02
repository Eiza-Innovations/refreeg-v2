import type { Option } from "@/types/options";
import type {
  AudienceFilters,
  BooleanFilterKey,
} from "@/types/email-audience-types";

/** Three-way choice for yes/no filters; "any" leaves the filter off. */
export const yesNoAnyOptions = [
  { label: "Either", value: "any" },
  { label: "Yes", value: "yes" },
  { label: "No", value: "no" },
] as const satisfies readonly Option[];

export const kycFilterOptions = [
  { label: "Any", value: "any" },
  { label: "Verified", value: "approved" },
  { label: "Under review", value: "pending" },
  { label: "Rejected", value: "rejected" },
  { label: "Never submitted", value: "none" },
] as const satisfies readonly Option[];

/** Yes/no audience filters, one row each; the value is the filter's key. */
export const booleanFilterOptions = [
  { label: "Has a live campaign", value: "hasActiveCampaign" },
  { label: "Started a petition", value: "startedPetition" },
  { label: "Signed a petition", value: "signedPetition" },
  { label: "Has a wishlist", value: "hasWishlist" },
  { label: "Gave to a wishlist", value: "gaveToWishlist" },
] as const satisfies readonly Option[];

/** How each yes/no filter reads in an audience description. */
export const booleanFilterPhrases: Record<
  BooleanFilterKey,
  { yes: string; no: string }
> = {
  hasActiveCampaign: {
    yes: "with a live campaign",
    no: "without a live campaign",
  },
  startedPetition: {
    yes: "who started a petition",
    no: "who never started a petition",
  },
  signedPetition: {
    yes: "who signed a petition",
    no: "who never signed a petition",
  },
  hasWishlist: { yes: "with a wishlist", no: "without a wishlist" },
  gaveToWishlist: {
    yes: "who gave to a wishlist",
    no: "who never gave to a wishlist",
  },
};

export const kycPhrases: Record<NonNullable<AudienceFilters["kyc"]>, string> = {
  approved: "who are identity verified",
  pending: "whose identity check is under review",
  rejected: "whose identity check was rejected",
  none: "who never submitted an identity check",
};
