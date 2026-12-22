jest.mock("@/lib/notifications/web-push-events", () => ({
  recordWebEvent: jest.fn().mockResolvedValue(undefined),
  recordCampaignFunding: jest.fn().mockResolvedValue(undefined),
  recordWishlistFunding: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: jest.fn(),
    wishlist_contributions: {
      findFirst: jest.fn(),
    },
    wishlist_items: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    wishlists: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn().mockResolvedValue({ user: { id: "owner-1" } }),
}));

jest.mock("@/lib/wishlist/payout", () => ({
  resolveOwnerPayoutState: jest.fn(),
  wishlistSharePath: jest.fn().mockReturnValue("/nomso/w/christmas"),
}));

jest.mock("@/lib/wishlist/payout.server", () => ({
  revalidateSharePath: jest.fn(),
}));

jest.mock("@/services/mail", () => ({
  sendWishlistContributionEmail: jest.fn().mockResolvedValue({ success: true }),
  sendWishlistItemFundedEmail: jest.fn().mockResolvedValue({ success: true }),
  sendWishlistGiftReceiptEmail: jest.fn().mockResolvedValue({ success: true }),
}));

import { prisma } from "@/lib/prisma";
import { recordWishlistContribution } from "@/lib/wishlist/contributions";
import { revalidateSharePath } from "@/lib/wishlist/payout.server";
import {
  sendWishlistContributionEmail,
  sendWishlistGiftReceiptEmail,
  sendWishlistItemFundedEmail,
} from "@/services/mail";

process.env.WISHLIST_COMMISSION_BPS = "500";
process.env.WISHLIST_COMMISSION_ENABLED = "1";

/** Deduction-priced item row as the FOR UPDATE lock would return it. */
function lockedItem(overrides: Record<string, unknown> = {}) {
  return {
    id: "item-9",
    name: "Study desk",
    price: "100000",
    contributed: "79000",
    funded_at: null,
    // Deduction model: givers fund the item price; the 5% commission budget
    // reconciles with the 5% of gross already collected (79,000 * 0.05).
    funding_target: "100000",
    commission_amount: "5000",
    net_allocated: "75050",
    commission_collected: "3950",
    legacy_net_baseline: "0",
    pricing_version: 3,
    sort_order: 0,
    wishlist_id: "w-1",
    ...overrides,
  };
}

/**
 * Build a transaction client that replays locked rows and records every
 * allocation row + counter update written by applyAllocationLedger.
 */
function makeTx(lockedRows: Record<string, unknown>[] = [lockedItem()]) {
  const allocations: Record<string, unknown>[] = [];
  const itemUpdates: { id: string; data: Record<string, unknown> }[] = [];
  const contributionUpdates: { id: string; data: Record<string, unknown> }[] =
    [];
  let createdContribution: Record<string, unknown> | null = null;

  const tx = {
    $queryRaw: jest.fn().mockResolvedValue(lockedRows),
    wishlist_items: {
      updateMany: jest.fn().mockImplementation(({ where, data }: any) => {
        itemUpdates.push({ id: where.id, data });
        return Promise.resolve({ count: 1 });
      }),
    },
    wishlist_allocations: {
      create: jest.fn().mockImplementation(({ data }: any) => {
        const row = { id: `alloc-${allocations.length + 1}`, ...data };
        allocations.push(row);
        return Promise.resolve(row);
      }),
    },
    wishlist_contributions: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findFirst: jest.fn().mockResolvedValue(null),
      findFirstOrThrow: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }: any) => {
        createdContribution = {
          id: "c-1",
          created_at: new Date("2026-11-29T10:00:00Z"),
          ...data,
        };
        return Promise.resolve(createdContribution);
      }),
      update: jest.fn().mockImplementation(({ where, data }: any) => {
        contributionUpdates.push({ id: where.id, data });
        return Promise.resolve({ id: where.id, ...data });
      }),
    },
    __allocations: allocations,
    __itemUpdates: itemUpdates,
    __contributionUpdates: contributionUpdates,
    __createdContribution: () => createdContribution,
  };
  return tx;
}

const giverData = {
  amount: 105000,
  name: "Adaeze",
  email: "adaeze@example.com",
  message: "Merry Christmas!",
  isAnonymous: false,
};

describe("recordWishlistContribution (commission ledger + overflow)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      null,
    );
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue({
      id: "item-9",
      name: "Study desk",
      price: "100000",
      contributed: "79000",
      wishlist_id: "w-1",
      pricing_version: 3,
    });
    (prisma.wishlists.findUnique as jest.Mock).mockResolvedValue({
      id: "w-1",
      title: "Nomso's Christmas Wishlist",
      slug: "christmas",
      user: {
        fullName: "Nomso Okeke",
        email: "nomso@example.com",
        username: "nomso",
      },
    });
  });

  it("writes one immutable allocation row with gross = net + commission and updates item counters", async () => {
    const tx = makeTx([lockedItem()]);
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(tx));

    const result = await recordWishlistContribution(
      "item-9",
      "user-1",
      { ...giverData, amount: 21000 },
      "ref_1",
      "paystack",
    );

    expect(result.paystack_reference).toBe("ref_1");

    const allocs = tx.__allocations as Record<string, unknown>[];
    expect(allocs).toHaveLength(1);
    expect(allocs[0].item_id).toBe("item-9");
    expect(Number(allocs[0].gross)).toBe(21000);
    // The gift finishes the item: exact remainders -> 95% net, 5% commission.
    expect(Number(allocs[0].net)).toBe(19950);
    expect(Number(allocs[0].commission)).toBe(1050);
    expect(allocs[0].pricing_version).toBe(3);

    // Item counters incremented by gross/net/commission.
    const itemUpdates = tx.__itemUpdates as { id: string; data: any }[];
    expect(itemUpdates).toHaveLength(1);
    expect(Number(itemUpdates[0].data.contributed.increment)).toBe(21000);
    expect(Number(itemUpdates[0].data.net_allocated.increment)).toBe(19950);
    expect(Number(itemUpdates[0].data.commission_collected.increment)).toBe(
      1050,
    );

    // Ledger row carries the actual settled net + commission.
    const contribUpdates = tx.__contributionUpdates as {
      id: string;
      data: any;
    }[];
    expect(contribUpdates).toHaveLength(1);
    expect(contribUpdates[0].data.creator_net).toBe(19950);
    expect(contribUpdates[0].data.commission).toBe(1050);
    expect(contribUpdates[0].data.settlement_flagged).toBe(false);
  });

  it("splits an oversized gift across open items with one allocation row each and one service fee", async () => {
    const tx = makeTx([
      lockedItem({ id: "item-9", name: "Study desk", contributed: "79000" }),
      lockedItem({
        id: "item-2",
        name: "Generator",
        price: "1000000",
        contributed: "790000",
        funding_target: "1000000",
        commission_amount: "50000",
        net_allocated: "750500",
        commission_collected: "39500",
        sort_order: 1,
      }),
    ]);
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(tx));

    const result = await recordWishlistContribution(
      "item-9",
      "user-1",
      giverData,
      "ref_2",
      "paystack",
    );

    const allocs = tx.__allocations as Record<string, unknown>[];
    expect(allocs).toHaveLength(2);
    const desk = allocs.find((a) => a.item_id === "item-9")!;
    const gen = allocs.find((a) => a.item_id === "item-2")!;
    expect(Number(desk.gross)).toBe(21000);
    expect(Number(desk.net)).toBe(19950);
    expect(Number(desk.commission)).toBe(1050);
    expect(Number(gen.gross)).toBe(84000);
    expect(Number(gen.net)).toBe(79800);
    expect(Number(gen.commission)).toBe(4200);

    // One contribution row, summed net 99,750 and commission 5,250 (95% / 5%).
    expect(result.paystack_reference).toBe("ref_2");
    const contribUpdates = tx.__contributionUpdates as {
      id: string;
      data: any;
    }[];
    expect(contribUpdates[0].data.creator_net).toBe(99750);
    expect(contribUpdates[0].data.commission).toBe(5250);

    expect(sendWishlistGiftReceiptEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 105000,
        splits: [
          { itemName: "Study desk", amount: 21000 },
          { itemName: "Generator", amount: 84000 },
        ],
      }),
    );
    expect(sendWishlistContributionEmail).toHaveBeenCalledTimes(1);
  });

  it("flags unabsorbable residue in a race instead of creating a credit row", async () => {
    // Only item-9 with 21,000 room; gift 30,000 leaves 9,000 residue.
    const tx = makeTx([lockedItem({ id: "item-9", contributed: "79000" })]);
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(tx));

    const result = await recordWishlistContribution(
      "item-9",
      "user-1",
      { ...giverData, amount: 30000 },
      "ref_3",
      "paystack",
    );

    const allocs = tx.__allocations as Record<string, unknown>[];
    expect(allocs).toHaveLength(1);
    expect(Number(allocs[0].gross)).toBe(21000);
    // No second allocation / credit row for the residue.
    expect(result.amount).toBe(30000);

    expect(sendWishlistContributionEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 30000,
        splits: [
          { itemName: "Study desk", amount: 21000 },
          { itemName: "Not applied (wishlist filled up)", amount: 9000 },
        ],
      }),
    );
  });

  it("never records the same charge twice", async () => {
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue({
      id: "c-1",
      item_id: "item-9",
      amount: 21000,
      name: "Adaeze",
      email: "adaeze@example.com",
      message: null,
      is_anonymous: false,
      paystack_reference: "ref_2",
      status: "completed",
      created_at: new Date(),
    });

    const result = await recordWishlistContribution(
      "item-9",
      "user-1",
      giverData,
      "ref_2",
      "paystack",
    );

    expect(result.paystack_reference).toBe("ref_2");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(sendWishlistGiftReceiptEmail).not.toHaveBeenCalled();
    expect(revalidateSharePath).not.toHaveBeenCalled();
  });

  it("sends a funded email only for items this payment newly finishes", async () => {
    // item-9 needs exactly 21,000 to finish (100,000 - 79,000).
    const tx = makeTx([lockedItem({ id: "item-9", contributed: "79000" })]);
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(tx));

    await recordWishlistContribution(
      "item-9",
      "user-1",
      { ...giverData, amount: 21000 },
      "ref_4",
      "paystack",
    );

    expect(sendWishlistItemFundedEmail).toHaveBeenCalledTimes(1);
    expect(sendWishlistItemFundedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        itemName: "Study desk",
        amount: 21000,
        netAmount: 19950,
        commission: 1050,
      }),
    );
  });
});
