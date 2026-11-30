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
import { recordWishlistContribution } from "@/actions/wishlists/wishlist-actions";
import { revalidateSharePath } from "@/lib/wishlist/payout.server";
import {
  sendWishlistContributionEmail,
  sendWishlistGiftReceiptEmail,
} from "@/services/mail";

/**
 * The recorder plans before its transaction and takes each part with an
 * atomic conditional UPDATE ($queryRaw). This harness replays queued fill
 * results, mirroring what Postgres would RETURN for each take.
 */
function makeTx(
  overrides: {
    target?: Record<string, unknown>;
    candidates?: Record<string, unknown>[];
  } = {},
) {
  const created: Record<string, unknown>[] = [];
  const candidates = overrides.candidates ?? [
    {
      id: "item-9",
      name: "Study desk",
      price: 80000,
      contributed: 52400,
      wishlist_id: "w-1",
    },
    {
      id: "item-2",
      name: "Generator",
      price: 2400,
      contributed: 0,
      wishlist_id: "w-1",
    },
  ];
  const target = {
    id: "item-9",
    name: "Study desk",
    price: 80000,
    contributed: 52400,
    wishlist_id: "w-1",
    ...overrides.target,
  };

  (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(target);
  (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue(candidates);

  const tx = {
    wishlist_items: {
      findUnique: jest.fn().mockResolvedValue(target),
      findMany: jest.fn().mockResolvedValue(candidates),
    },
    $queryRaw: jest.fn(),
    wishlist_contributions: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findFirst: jest.fn().mockResolvedValue(null),
      findFirstOrThrow: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }: any) => {
        const row = {
          id: `c-${created.length + 1}`,
          created_at: new Date("2026-11-29T10:00:00Z"),
          ...data,
        };
        created.push(row);
        return Promise.resolve(row);
      }),
    },
    __created: created,
  };
  return tx;
}

function queueFill(
  tx: ReturnType<typeof makeTx>,
  fills: ({ filled: number; needBefore: number } | null)[],
) {
  for (const fill of fills) {
    tx.$queryRaw.mockResolvedValueOnce(
      fill === null
        ? []
        : ([{ filled: fill.filled, need_before: fill.needBefore }] as never),
    );
  }
}

const giverData = {
  amount: 30000,
  name: "Adaeze",
  email: "adaeze@example.com",
  message: "Merry Christmas!",
  isAnonymous: false,
};

describe("recordWishlistContribution (overflow gifting)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      null,
    );
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.$transaction as jest.Mock).mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => callback,
    );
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

  it("records a single-item gift as one contribution row with the bare reference", async () => {
    const tx = makeTx();
    queueFill(tx, [{ filled: 27600, needBefore: 27600 }]);
    (prisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx),
    );

    const result = await recordWishlistContribution(
      "item-9",
      "user-1",
      { ...giverData, amount: 27600 },
      "ref_1",
      "paystack",
    );

    expect(result.paystack_reference).toBe("ref_1");
    const created = tx.__created as Record<string, unknown>[];
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      item_id: "item-9",
      paystack_reference: "ref_1",
      amount: 27600,
    });
    expect(created[0].message).toBe("Merry Christmas!");
  });

  it("splits an oversized gift across open items while recording one contribution row", async () => {
    const tx = makeTx();
    // The desk can only take ₦27,600 of the ₦30,000; the Generator takes ₦2,400.
    queueFill(tx, [
      { filled: 27600, needBefore: 27600 },
      { filled: 2400, needBefore: 2400 },
    ]);
    (prisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx),
    );

    const result = await recordWishlistContribution(
      "item-9",
      "user-1",
      giverData,
      "ref_2",
      "paystack",
    );

    const created = tx.__created as Record<string, unknown>[];
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      item_id: "item-9",
      amount: 30000,
      paystack_reference: "ref_2",
      message: "Merry Christmas!",
    });
    expect(result.paystack_reference).toBe("ref_2");

    // ONE receipt per charge to the giver and ONE consolidated email to the owner.
    expect(sendWishlistGiftReceiptEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 30000,
        splits: [
          { itemName: "Study desk", amount: 27600 },
          { itemName: "Generator", amount: 2400 },
        ],
      }),
    );
    expect(sendWishlistContributionEmail).toHaveBeenCalledTimes(1);
    expect(sendWishlistContributionEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        itemName: "Study desk",
        amount: 30000,
        giftNote: "Merry Christmas!",
        splits: [
          { itemName: "Study desk", amount: 27600 },
          { itemName: "Generator", amount: 2400 },
        ],
      }),
    );
  });

  it("drops any unabsorbable residue in a race instead of creating a credit row", async () => {
    const tx = makeTx({
      target: { contributed: 78000 }, // desk needs ₦2,000 of the ₦30,000
      candidates: [
        {
          id: "item-9",
          name: "Study desk",
          price: 80000,
          contributed: 78000,
          wishlist_id: "w-1",
        },
      ],
    });
    queueFill(tx, [{ filled: 2000, needBefore: 2000 }]);
    (prisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx),
    );

    const result = await recordWishlistContribution(
      "item-9",
      "user-1",
      giverData,
      "ref_3",
      "paystack",
    );

    const created = tx.__created as Record<string, unknown>[];
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      item_id: "item-9",
      amount: 30000,
      paystack_reference: "ref_3",
    });
    expect(result.amount).toBe(30000);
    expect(sendWishlistContributionEmail).toHaveBeenCalledTimes(1);
    expect(sendWishlistContributionEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        itemName: "Study desk",
        amount: 30000,
        splits: [
          { itemName: "Study desk", amount: 2000 },
          { itemName: "Not applied (wishlist filled up)", amount: 28000 },
        ],
      }),
    );
  });

  it("never records the same charge twice", async () => {
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue({
      id: "c-1",
      item_id: "item-9",
      amount: 27600,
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
});
