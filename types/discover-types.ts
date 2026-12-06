import type { Cause } from "@/types/cause-types";
import type { Petition } from "@/types/petition-types";
import type { FilterChip } from "@/lib/causes/discover-summary";
import type { useDiscoverSearch } from "@/hooks/use-discover-search";
import type { DISCOVER_TABS } from "@/lib/causes/discover-constants";
import type { getQuickDonateProps } from "@/actions/causes/cause-detail-actions";

export type DiscoverTab = (typeof DISCOVER_TABS)[number]["id"];

export type DiscoverSort =
  | "most-urgent"
  | "closest-to-goal"
  | "newest"
  | "most-given"
  | "closing-soonest";

export interface DiscoverFilters {
  categories?: string[];
  location?: string;
  urgentOnly?: boolean;
  verifiedOnly?: boolean;
  claimedOnly?: boolean;
  nearGoalOnly?: boolean;
  minAmountNeeded?: number;
  maxAmountNeeded?: number;
  includeType?: "all" | "campaigns" | "petitions";
  search?: string;
  sortBy?: DiscoverSort;
}

export interface DiscoverItem {
  type: "campaign" | "petition";
  id: string;
  /** Campaigns only; null for petitions and campaigns without a slug. */
  slug: string | null;
  title: string;
  image: string | null;
  orgName: string;
  verified: boolean;
  raised: number;
  goal: number;
  percent: number;
  daysLeft: number | null;
  urgent: boolean;
  location: string | null;
  paused: boolean;
  createdAt: string;
  /** Completed donations; null for petitions. */
  giftCount: number | null;
}

export type DiscoverCardProps = {
  item: DiscoverItem;
  view: "grid" | "list";
  /** Server-rendered initial saved state for this item. */
  initialBookmarked?: boolean;
  onGiveClick: () => void;
  onPledgeClick: () => void;
  /** Petitions only. */
  onSignClick?: () => void;
};

export type DiscoverEmptyExplanation = {
  suggestion: (FilterChip & { count: number }) | null;
  causeOnlyCount: number | null;
};

export type QuickDonateModalProps = NonNullable<
  Awaited<ReturnType<typeof getQuickDonateProps>>
>;

export type GivePaymentProvider = "paystack" | "flutterwave";

export type OrgResult = {
  id: string;
  name: string;
  logoUrl: string | null;
  username: string | null;
  isVerified: boolean;
};

export type SearchResultRowProps = {
  item: DiscoverItem;
  query: string;
  onSelect: () => void;
};

export type SearchOrganizationRowProps = {
  org: OrgResult;
  query: string;
  onSelect: () => void;
};

export type DiscoverQueryFilters = Pick<
  DiscoverFilters,
  | "categories"
  | "location"
  | "urgentOnly"
  | "verifiedOnly"
  | "claimedOnly"
  | "minAmountNeeded"
  | "maxAmountNeeded"
  | "includeType"
  | "search"
>;

export type DiscoverSearchResultsProps = {
  search: ReturnType<typeof useDiscoverSearch>;
  inputPlaceholder?: string;
  autoFocus?: boolean;
  listClassName?: string;
  /** Set when the caller renders its own input (inline combobox header). */
  hideInput?: boolean;
};

/** What `/api/search` sends; the search hook shapes it for display. */
export type DiscoverSearchRecords = {
  campaigns: Cause[];
  petitions: Petition[];
  organizations: OrgResult[];
  totalCount: number;
};

export type DiscoverSearchResponse = {
  campaigns: DiscoverItem[];
  petitions: DiscoverItem[];
  organizations: OrgResult[];
  totalCount: number;
};
