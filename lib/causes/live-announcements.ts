import { cache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import type {
  LiveAnnouncementRecord,
  TimedAnnouncementRecord,
} from "@/types/announcement";

export const LIVE_ANNOUNCEMENTS_CACHE_TAG = "live-announcements";
const LIVE_ANNOUNCEMENTS_LIMIT = 12;
const LIVE_ANNOUNCEMENTS_REVALIDATE_SECONDS = 300;

export function maskAnnouncementReference(
  ref?: string | null,
): string | undefined {
  if (!ref) return undefined;
  const trimmed = ref.trim();
  if (!trimmed) return undefined;
  if (trimmed.length <= 10) return trimmed;
  return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}

/**
 * Queries the latest completed campaign donations and public wishlist gifts
 * with no date cutoff so the banner stays populated during quiet periods.
 */
export async function fetchLiveAnnouncementRecords(
  limit = LIVE_ANNOUNCEMENTS_LIMIT,
): Promise<LiveAnnouncementRecord[]> {
  try {
    const [donations, wishlistGifts] = await Promise.all([
      prisma.donation.findMany({
        where: {
          status: "completed",
          cause: {
            status: "approved",
            deleted_at: null,
          },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          id: true,
          amount: true,
          paystack_reference: true,
          createdAt: true,
          causeId: true,
          cause: {
            select: { title: true },
          },
        },
      }),
      prisma.wishlist_contributions.findMany({
        where: {
          status: "completed",
          item: {
            wishlist: {
              status: "active",
              is_public: true,
              deleted_at: null,
            },
          },
        },
        orderBy: { created_at: "desc" },
        take: limit,
        select: {
          id: true,
          amount: true,
          paystack_reference: true,
          created_at: true,
          item: {
            select: {
              name: true,
              wishlist: {
                select: {
                  title: true,
                  slug: true,
                  user: { select: { username: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    const entries: TimedAnnouncementRecord[] = [
      ...donations.map((d) => ({
        sortAtMs: d.createdAt ? new Date(d.createdAt).getTime() : 0,
        record: {
          id: `donation-${d.id}`,
          status: "live",
          amount: Number(d.amount ?? 0),
          currency: "NGN",
          campaignTitle: d.cause.title,
          txReference: maskAnnouncementReference(d.paystack_reference),
          href: `/campaigns/${d.causeId}`,
        },
      })),
      ...wishlistGifts.map((w) => {
        const username = w.item.wishlist.user?.username;
        const slug = w.item.wishlist.slug;
        return {
          sortAtMs: w.created_at ? new Date(w.created_at).getTime() : 0,
          record: {
            id: `wishlist-${w.id}`,
            status: "live",
            amount: Number(w.amount ?? 0),
            currency: "NGN",
            campaignTitle: w.item.wishlist.title || w.item.name,
            txReference: maskAnnouncementReference(w.paystack_reference),
            href: username && slug ? `/${username}/${slug}` : "/wishlists",
          },
        };
      }),
    ];

    entries.sort((a, b) => b.sortAtMs - a.sortAtMs);
    return entries.slice(0, limit).map((entry) => entry.record);
  } catch (error) {
    console.error("Failed to fetch live announcement records:", error);
    return [];
  }
}

const getCachedLiveAnnouncements = unstable_cache(
  async () => fetchLiveAnnouncementRecords(LIVE_ANNOUNCEMENTS_LIMIT),
  ["live-announcements"],
  {
    tags: [LIVE_ANNOUNCEMENTS_CACHE_TAG],
    revalidate: LIVE_ANNOUNCEMENTS_REVALIDATE_SECONDS,
  },
);

export const getLiveAnnouncements = cache(async () =>
  getCachedLiveAnnouncements(),
);

export function revalidateLiveAnnouncements(): void {
  try {
    revalidateTag(LIVE_ANNOUNCEMENTS_CACHE_TAG);
  } catch {
    // No-op outside Next.js request/cache lifecycle (e.g., unit tests or CLI scripts).
  }
}
