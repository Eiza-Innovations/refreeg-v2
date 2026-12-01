import type { Option } from "@/types/options";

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

/** Yes/no audience filters shown as a row each: key, label and hint. */
export const booleanFilterFields = [
  { key: "hasActiveCampaign", label: "Has a live campaign" },
  { key: "startedPetition", label: "Started a petition" },
  { key: "signedPetition", label: "Signed a petition" },
  { key: "hasWishlist", label: "Has a wishlist" },
  { key: "gaveToWishlist", label: "Gave to a wishlist" },
] as const;
