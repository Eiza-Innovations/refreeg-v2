export type WebPushPreferences = {
  new_campaigns: boolean;
  campaign_funding: boolean;
  wishlist_activity: boolean;
  campaign_updates: boolean;
  product_news: boolean;
  quiet_hours: boolean;
};

export type WebPushCategory = Exclude<keyof WebPushPreferences, "quiet_hours">;

export type WebPushEventKind =
  | "publication"
  | "campaign_donation"
  | "campaign_milestone"
  | "wishlist_contribution"
  | "wishlist_milestone"
  | "wishlist_item"
  | "campaign_update"
  | "broadcast"
  | "announcement";

export type WebPushMessage = {
  title: string;
  message: string;
  url: string;
  category: WebPushCategory;
  dedupeKey: string;
  type: string;
};
