import { campaignCategoryStyles } from "@/lib/causes/campaign-categories";

export const DISCOVER_RESULT_CAP = 120;
export const DISCOVER_PAGE_SIZE = 12;
export const DISCOVER_SEARCH_MAX_LENGTH = 100;
export const DISCOVER_EMPTY_SEARCH = {
  campaigns: [],
  petitions: [],
  organizations: [],
  totalCount: 0,
};

export const DISCOVER_CACHE_TAG = "discover";
export const DISCOVER_CACHE_SECONDS = 60;

export const DISCOVER_CATEGORY_IDS = campaignCategoryStyles.map((c) => c.id);
export const DISCOVER_VIEW_STORAGE_KEY = "discover:view";
export const DISCOVER_VISIBLE_CATEGORY_COUNT = 4;
export const DISCOVER_AMOUNT_STEPS = 100;

export const DISCOVER_AVATAR_TONES = [
  "bg-lime text-ink",
  "bg-ink text-ink-foreground",
  "bg-rust text-rust-foreground",
  "bg-forest text-white",
  "bg-cyan text-ink",
] as const;

export const DISCOVER_TABS = [
  { id: "all", label: "All" },
  { id: "for-you", label: "For you" },
  { id: "urgent", label: "Urgent" },
  { id: "closing-soon", label: "Closing this week" },
  { id: "petitions", label: "Petitions" },
  { id: "new", label: "New" },
] as const;
