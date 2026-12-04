import type { Wishlist, WishlistContribution, WishlistItem } from "@/types";

export const toIso = (value: Date | string | null | undefined) =>
  value instanceof Date ? value.toISOString() : (value ?? null);

export const mapPrismaToWishlist = (w: any): Wishlist => ({
  ...w,
  created_at: toIso(w.created_at),
  updated_at: toIso(w.updated_at),
});

export const mapPrismaToWishlistItem = (i: any): WishlistItem => ({
  ...i,
  price: Number(i.price),
  contributed: Number(i.contributed),
  funded_at: toIso(i.funded_at),
  created_at: toIso(i.created_at),
  updated_at: toIso(i.updated_at),
  pricing_version: i.pricing_version ?? null,
  commission_rate_bps: i.commission_rate_bps ?? 0,
  commission_amount:
    i.commission_amount != null ? Number(i.commission_amount) : 0,
  funding_target: i.funding_target != null ? Number(i.funding_target) : null,
  legacy_net_baseline:
    i.legacy_net_baseline != null ? Number(i.legacy_net_baseline) : 0,
  net_allocated: i.net_allocated != null ? Number(i.net_allocated) : 0,
  commission_collected:
    i.commission_collected != null ? Number(i.commission_collected) : 0,
});

export const mapPrismaToWishlistContribution = (
  c: any,
): WishlistContribution => ({
  ...c,
  amount: Number(c.amount),
  created_at: toIso(c.created_at),
  owner_user_id: c.owner_user_id ?? null,
  wishlist_id: c.wishlist_id ?? null,
  creator_net: c.creator_net != null ? Number(c.creator_net) : null,
  commission: c.commission != null ? Number(c.commission) : null,
  service_fee: c.service_fee != null ? Number(c.service_fee) : null,
  quoted_processor_fee:
    c.quoted_processor_fee != null ? Number(c.quoted_processor_fee) : null,
  actual_processor_fee:
    c.actual_processor_fee != null ? Number(c.actual_processor_fee) : null,
  total_charged: c.total_charged != null ? Number(c.total_charged) : null,
  pricing_version: c.pricing_version ?? null,
  destination_snapshot: c.destination_snapshot ?? null,
  settlement_flagged: c.settlement_flagged ?? false,
});

export const pickPreviewImages = (
  items: { image_url: string | null | undefined }[],
  limit = 3,
): string[] =>
  items
    .map((item) => item.image_url)
    .filter((url): url is string => Boolean(url))
    .slice(0, limit);
