import type { ReactNode } from "react";
import type { campaign_follows, cause_edits } from "@prisma/client";
import type {
  CauseStatus,
  Category,
  subHeadings,
  subHeadingWithSubDescription,
} from "./common-types";
import type { CAUSE_STATUS_VARIANT } from "@/lib/causes/campaign-constants";

export type DeviceLocation = {
  latitude: number;
  longitude: number;
  accuracy: number;
  capturedAt: number;
};

export interface Cause {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  goal: number;
  raised: number;
  donors_count?: number;
  status: CauseStatus;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  image?: string | null;
  days_active?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  multimedia?: string[];
  video_links?: string[];
  sections?: { heading: string; description: string }[];
  trust_score?: {
    impact: string;
    readability: string;
    transparency: string;
  };
  verified_status?: "verified" | "in_review" | "pending";
  summary?: string | null;
  location?: string | null;
  faqs?: { question: string; answer: string }[];
  profiles?: {
    full_name: string | null;
    email?: string;
    profile_photo: string | null;
    is_verified?: boolean;
  };
  compliance_paused?: boolean;
  compliance_paused_at?: string;
  /** Still shown in public listings, but the detail page is locked. See prisma/schema/cause.prisma. */
  paused?: boolean;
  paused_at?: string | null;
  slug?: string | null;
}
/** A cause as the dashboard's matched list loads it. */
export type DashboardCause = Cause & {
  profiles?: { full_name?: string | null; is_verified?: boolean };
};

export interface DashboardCampaignCardProps {
  cause: DashboardCause;
  giftCount: number;
  initialBookmarked?: boolean;
}

export interface CauseWithSubHeading extends Cause {
  sub_heading: subHeadingWithSubDescription[];
}

export interface CauseWithUser extends Cause {
  user: {
    name: string;
    email: string;
    sub_account_code?: string;
    username: string;
    profile_photo?: string | null;
    flutterwave_sub_account_id?: string | null;
    is_verified?: boolean;
  };
  isFollowing?: boolean;
}

export interface CauseFormData {
  title: string;
  description?: string;
  category: string;
  goal: string | number;
  currency: string;
  coverImage: File | string | null;
  image?: string;
  sections?: { heading: string; description: string }[];
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  multimedia: (File | string)[];
  video_links?: string[];
  summary?: string | null;
  location: string;
  deviceLocation?: DeviceLocation | null;
}
export interface CauseFilterOptions {
  category?: string;
  categories?: string[];
  limit?: number;
  offset?: number;
  search?: string;
  sortBy?: "recommended" | "latest" | "most-funded" | "ending-soon";
  location?: string;
  urgentOnly?: boolean;
  verifiedOnly?: boolean;
  claimedOnly?: boolean;
  minAmountNeeded?: number;
  maxAmountNeeded?: number;
}

export interface QuickDonateFormProps {
  causeId: string;
  causeSlug?: string | null;
  causeTitle: string;
  causeImage?: string | null;
  causeMultimedia?: string[];
  goal: number;
  raised: number;
  subaccount?: string;
  defaultName?: string;
  defaultEmail?: string;
  defaultAnonymous?: boolean;
  userId?: string;
  variant?: "page" | "modal";
}

export type CampaignCategorySelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  invalid?: boolean;
  className?: string;
  variant?: "select" | "tiles";
};

export type LocationSuggestion = {
  id: string;
  label: string;
  type: "city" | "state" | "country";
};

export type CampaignLocationAutocompleteProps = {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  className?: string;
};

export interface CauseDropdownProps {
  causeId: string;
  causeSlug?: string | null;
}

export type DeviceLocationFieldProps = {
  value: string;
  invalid?: boolean;
  className?: string;
  onVerified: (location: string, deviceLocation: DeviceLocation) => void;
  onVerificationStarted?: () => void;
};

export interface DonateButtonProps {
  type?: "cause" | "petition";
  id?: string;
  href?: string;
  fullWidth?: boolean;
  onClick?: () => void;
  disableLink?: boolean;
}

export interface DonationFormProps {
  causeId: string;
  profile: {
    email?: string;
    name?: string;
    id?: string;
  };
  subaccount?: string;
  flutterwaveSubAccountId?: string;
  status: CauseStatus;
  causeName?: string;
  causeUrl?: string;
  recurring?: "one_time" | "weekly" | "monthly";
  tip?: number;
  onTipChange?: (tip: number) => void;
  initialAmount?: number;
  hideHeader?: boolean;
  hideAmountField?: boolean;
  hideCheckoutSummary?: boolean;
  flush?: boolean;
  beforeFields?: ReactNode;
  afterFields?: ReactNode;
  submitClassName?: string;
  submitLabel?: string;
  compactOptionalFields?: boolean;
  optionalFieldsExtra?: ReactNode;
  stickySubmit?: boolean;
}

export type CauseStatusKey = keyof typeof CAUSE_STATUS_VARIANT;

export type MyCauseCardProps = {
  cause: Pick<
    Cause,
    | "id"
    | "slug"
    | "title"
    | "description"
    | "category"
    | "status"
    | "compliance_paused"
    | "goal"
    | "raised"
    | "created_at"
    | "updated_at"
    | "rejection_reason"
  >;
  hasCryptoDonations?: boolean;
  pendingMilestones?: number[];
};

export interface MyCausesListProps {
  status: string;
  userId: string;
}

export type OrganizationDashboardProps = {
  workspace: {
    name: string;
    industry: string;
    address: string;
    logoUrl: string;
    currentUserRole: string;
    verificationStatus: string;
    members: Array<unknown>;
    invitations: Array<unknown>;
  };
  profile: {
    username?: string | null;
    is_verified?: boolean;
  } | null;
  stats: {
    totalRaised?: number | string | null;
    totalDonors?: number | string | null;
    activeCauses?: number | string | null;
  } | null;
  petitionStats: {
    totalDonors?: number | string | null;
    activePetitions?: number | string | null;
  } | null;
  donationTrends: Array<{ month: string; amount: number | string | null }>;
  causes: unknown[];
  petitions: unknown[];
};

export type CauseTrustMetricsInput = {
  trust_score?: {
    impact: string;
    readability: string;
    transparency: string;
  };
  verified_status?: string;
};

export type CauseEditWithProfile = cause_edits & {
  profiles?: {
    full_name: string | null;
    email: string | null;
    profile_photo: string | null;
  };
  cause_edit_sections: { id: string; heading: string; description: string }[];
};

export type FollowCampaignResult =
  | { data: null; error: string }
  | { data: campaign_follows | { already_following: true }; error: null };
