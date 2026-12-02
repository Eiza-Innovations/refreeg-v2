import type { InputHTMLAttributes } from "react";
import type { booleanFilterOptions } from "@/lib/options/email-audience-filter.options";
import type { emailAudienceOptions } from "@/lib/options/email-audience.options";
import type { Option } from "@/types/options";

export type EmailAudience = (typeof emailAudienceOptions)[number]["value"];

/** Yes/no audience filters; the key is the field name on `AudienceFilters`. */
export type BooleanFilterKey = (typeof booleanFilterOptions)[number]["value"];

/** Tables the audience SQL looks people up in; fixed, so it is safe to splice. */
export type AudienceTable =
  | "causes"
  | "donations"
  | "kyc_verifications"
  | "petitions"
  | "signatures"
  | "wishlists"
  | "wishlist_contributions";

/** Narrowing rules on top of a base audience. Every field is optional. */
export type AudienceFilters = {
  /** Text the profile location (or interest location) contains. */
  location?: string;
  /** First and last day someone joined, as YYYY-MM-DD in Lagos time. */
  joinedFrom?: string;
  joinedTo?: string;
  lastDonatedWithinDays?: number;
  minTotalDonated?: number;
  minDonationCount?: number;
  /** true: must have one; false: must not have one; undefined: either. */
  hasActiveCampaign?: boolean;
  startedPetition?: boolean;
  signedPetition?: boolean;
  hasWishlist?: boolean;
  gaveToWishlist?: boolean;
  /** Best identity-check result on file; "none" means never submitted. */
  kyc?: "approved" | "pending" | "rejected" | "none";
};

/** Who an announcement goes to: a base group, narrowed, minus exclusions. */
export type AudienceSpec = {
  base: EmailAudience;
  /** Used when `base` is "specific_people": exactly these addresses. */
  includeEmails: string[];
  filters: AudienceFilters;
  /** People in any of these groups are left out. */
  excludeGroups: EmailAudience[];
  /** These addresses are left out. */
  excludeEmails: string[];
};

export type SavedAudience = {
  id: string;
  name: string;
  spec: AudienceSpec;
  createdAt: string;
};

export type AudienceRecipient = {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  displayName: string | null;
  fullName: string | null;
};

export type AudienceFieldProps = {
  spec: AudienceSpec;
  reach: number | null;
  /** Addresses in a "specific people" list that will not receive it. */
  unmatched: string[];
  error?: string;
  errors: Partial<Record<string, string>>;
  onChange: (spec: AudienceSpec) => void;
};

export type SaveAudienceDialogProps = {
  open: boolean;
  spec: AudienceSpec;
  onClose: () => void;
};

export type SavedAudienceMenuProps = {
  onPick: (spec: AudienceSpec) => void;
};

export type AudiencePanelProps = Pick<
  AudienceFieldProps,
  "spec" | "errors" | "onChange"
>;

export type DeleteSavedAudienceDialogProps = {
  audience: SavedAudience | null;
  onClose: () => void;
};

export type AudienceChoiceProps = {
  id: string;
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
};

export type AudienceInputFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "id"
> & {
  id: string;
  label: string;
  error?: string;
};

export type AudienceEmailListProps = {
  id: string;
  label: string;
  emails: string[];
  rows?: number;
  hint?: string;
  error?: string;
  onChange: (emails: string[]) => void;
};

export type AudienceRecipientsProps = Pick<
  AudienceFieldProps,
  "spec" | "unmatched" | "errors" | "onChange"
>;
