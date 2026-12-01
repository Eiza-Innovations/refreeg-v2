import type { EmailAudience } from "@/lib/options/email-audience.options";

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
  options: readonly { label: string; value: string }[];
  onChange: (value: string) => void;
};
