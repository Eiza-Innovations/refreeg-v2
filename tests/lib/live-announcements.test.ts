import {
  LIVE_ANNOUNCEMENTS_CACHE_TAG,
  fetchLiveAnnouncementRecords,
  maskAnnouncementReference,
  revalidateLiveAnnouncements,
} from "@/lib/causes/live-announcements";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
  revalidateTag: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    donation: {
      findMany: jest.fn(),
    },
    wishlist_contributions: {
      findMany: jest.fn(),
    },
  },
}));

describe("live-announcements", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("masks long transaction references and keeps short ones intact", () => {
    expect(maskAnnouncementReference("flw_1796296391148_5pvm3lf")).toBe(
      "flw_17...m3lf",
    );
    expect(maskAnnouncementReference("shortref")).toBe("shortref");
    expect(maskAnnouncementReference("")).toBeUndefined();
    expect(maskAnnouncementReference(null)).toBeUndefined();
  });

  it("merges completed campaign donations and wishlist gifts newest-first", async () => {
    (prisma.donation.findMany as jest.Mock).mockResolvedValue([
      {
        id: "d-1",
        amount: 5000,
        paystack_reference: "flw_1796286805159_ff0gvzq",
        createdAt: new Date("2026-12-03T08:00:00.000Z"),
        causeId: "cause-1",
        cause: { title: "Kidney Transplant" },
      },
      {
        id: "d-2",
        amount: 2000,
        paystack_reference: "T308018363655311",
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        causeId: "cause-2",
        cause: { title: "School Books" },
      },
    ]);

    (prisma.wishlist_contributions.findMany as jest.Mock).mockResolvedValue([
      {
        id: "w-1",
        amount: 15000,
        paystack_reference: "T605822664689996",
        created_at: new Date("2026-12-04T12:00:00.000Z"),
        item: {
          name: "Laptop",
          wishlist: {
            title: "Grad Wishlist",
            slug: "grad-wishlist",
            user: { username: "nomso" },
          },
        },
      },
    ]);

    const records = await fetchLiveAnnouncementRecords(2);

    expect(records).toEqual([
      {
        id: "wishlist-w-1",
        status: "live",
        amount: 15000,
        currency: "NGN",
        campaignTitle: "Grad Wishlist",
        txReference: "T60582...9996",
        href: "/nomso/grad-wishlist",
      },
      {
        id: "donation-d-1",
        status: "live",
        amount: 5000,
        currency: "NGN",
        campaignTitle: "Kidney Transplant",
        txReference: "flw_17...gvzq",
        href: "/campaigns/cause-1",
      },
    ]);
  });

  it("returns an empty array when the database query fails", async () => {
    (prisma.donation.findMany as jest.Mock).mockRejectedValue(
      new Error("DB timeout"),
    );
    (prisma.wishlist_contributions.findMany as jest.Mock).mockResolvedValue([]);

    const records = await fetchLiveAnnouncementRecords();
    expect(records).toEqual([]);
  });

  it("revalidates the live-announcements cache tag", () => {
    revalidateLiveAnnouncements();
    expect(revalidateTag).toHaveBeenCalledWith(LIVE_ANNOUNCEMENTS_CACHE_TAG);
  });
});
