import type { DISCOVER_TABS } from "@/lib/causes/discover-constants";
import type { getQuickDonateProps } from "@/actions/causes/cause-actions";
import type { explainNoResults } from "@/actions/causes/discover-actions";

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

export type DiscoverEmptyExplanation = Awaited<
  ReturnType<typeof explainNoResults>
>;

export type QuickDonateModalProps = NonNullable<
  Awaited<ReturnType<typeof getQuickDonateProps>>
>;

export type GivePaymentProvider = "paystack" | "flutterwave";
