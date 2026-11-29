jest.mock("@/lib/prisma", () => ({
  prisma: {
    wishlist_contributions: {
      findFirst: jest.fn(),
    },
    wishlist_items: {
      findUnique: jest.fn(),
    },
    wishlists: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

// The actions module imports the mail service at the top level; mock it so
// the aws-sdk ESM chain it drags in never loads in this sandbox.
jest.mock("@/services/mail", () => ({
  sendWishlistContributionEmail: jest.fn().mockResolvedValue(undefined),
  sendWishlistGiftReceiptEmail: jest.fn().mockResolvedValue(undefined),
  sendWishlistItemFundedEmail: jest.fn().mockResolvedValue(undefined),
}));

import { prisma } from "@/lib/prisma";
import {
  sendWishlistContributionEmail,
  sendWishlistGiftReceiptEmail,
  sendWishlistItemFundedEmail,
} from "@/services/mail";
import { recordWishlistContribution } from "@/actions/wishlists/wishlist-actions";

const contributionRow = {
  id: "c-1",
  item_id: "i-1",
  user_id: null,
  paystack_reference: "PSK_abc123",
  payment_provider: "paystack",
  amount: 2500,
  name: "Adaeze",
  email: "adaeze@example.com",
  message: null,
  is_anonymous: false,
  status: "completed",
  created_at: new Date("2026-11-26T10:00:00Z"),
  updated_at: new Date("2026-11-26T10:00:00Z"),
};

const namedGiver = {
  amount: 2500,
  name: "Adaeze",
  email: "adaeze@example.com",
  message: "Merry Christmas!",
  isAnonymous: false,
};

const mockSuccessPath = () => {
  // The overflow-aware recorder plans inside its transaction and takes the
  // amount with an atomic conditional UPDATE ($queryRaw).
  (prisma.$transaction as jest.Mock).mockImplementation(
    async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        wishlist_contributions: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          findFirst: jest.fn().mockResolvedValue(null),
          findFirstOrThrow: jest.fn().mockResolvedValue(contributionRow),
          create: jest.fn().mockResolvedValue(contributionRow),
        },
        wishlist_items: {
          findUnique: jest.fn().mockResolvedValue({
            id: "i-1",
            name: "A new study desk",
            price: 80000,
            contributed: 52500,
            wishlist_id: "w-1",
          }),
          findMany: jest.fn().mockResolvedValue([
            {
              id: "i-1",
              name: "A new study desk",
              price: 80000,
              contributed: 52500,
              wishlist_id: "w-1",
            },
          ]),
        },
        $queryRaw: jest
          .fn()
          .mockResolvedValue([{ filled: 2500, need_before: 67500 }]),
      };
      return fn(tx);
    },
  );
  (prisma.wishlists.findUnique as jest.Mock).mockResolvedValue({
    id: "w-1",
    title: "Nomso's Christmas Wishlist",
    slug: "nomsos-christmas-wishlist",
    user: {
      fullName: "Nomso Obi",
      email: "nomso@example.com",
      username: "nomso",
    },
  });
};

describe("recordWishlistContribution (giver receipt)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (sendWishlistContributionEmail as jest.Mock).mockResolvedValue(undefined);
    (sendWishlistGiftReceiptEmail as jest.Mock).mockResolvedValue(undefined);
    (sendWishlistItemFundedEmail as jest.Mock).mockResolvedValue(undefined);
  });

  it("sends the giver a receipt of their own gift once the charge lands", async () => {
    mockSuccessPath();
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      null,
    );

    await recordWishlistContribution("i-1", null, namedGiver, "PSK_abc123");

    expect(sendWishlistGiftReceiptEmail).toHaveBeenCalledTimes(1);
    expect(sendWishlistGiftReceiptEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "adaeze@example.com",
        giverName: "Adaeze",
        itemName: "A new study desk",
        wishlistTitle: "Nomso's Christmas Wishlist",
        amount: 2500,
        reference: "PSK_abc123",
        isAnonymous: false,
      }),
    );
    // The owner alert still fires alongside it.
    expect(sendWishlistContributionEmail).toHaveBeenCalledTimes(1);
  });

  it("still receipts an anonymous giver while masking their name to the owner", async () => {
    mockSuccessPath();
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      null,
    );

    await recordWishlistContribution("i-1", null, {
      ...namedGiver,
      name: undefined,
      message: undefined,
      isAnonymous: true,
    });

    expect(sendWishlistGiftReceiptEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "adaeze@example.com",
        isAnonymous: true,
      }),
    );
    expect(sendWishlistContributionEmail).toHaveBeenCalledWith(
      expect.objectContaining({ giverName: "An anonymous giver" }),
    );
  });

  it("never sends a second receipt when a replayed reference returns", async () => {
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      contributionRow,
    );

    const result = await recordWishlistContribution(
      "i-1",
      null,
      namedGiver,
      "PSK_abc123",
    );

    expect(result.id).toBe("c-1");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(sendWishlistGiftReceiptEmail).not.toHaveBeenCalled();
    expect(sendWishlistContributionEmail).not.toHaveBeenCalled();
  });

  it("skips the receipt when the giver left no email but still tells the owner", async () => {
    mockSuccessPath();
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      null,
    );

    await recordWishlistContribution("i-1", null, {
      ...namedGiver,
      email: "",
    });

    expect(sendWishlistGiftReceiptEmail).not.toHaveBeenCalled();
    expect(sendWishlistContributionEmail).toHaveBeenCalledTimes(1);
    expect(sendWishlistContributionEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "nomso@example.com" }),
    );
  });

  it("receipts the giver even when the owner has no email on file", async () => {
    mockSuccessPath();
    (prisma.wishlists.findUnique as jest.Mock).mockResolvedValue({
      id: "w-1",
      title: "Nomso's Christmas Wishlist",
      slug: "nomsos-christmas-wishlist",
      user: {
        fullName: "Nomso Obi",
        email: null,
        username: "nomso",
      },
    });
    (prisma.wishlist_contributions.findFirst as jest.Mock).mockResolvedValue(
      null,
    );

    await recordWishlistContribution("i-1", null, namedGiver, "PSK_abc123");

    expect(sendWishlistGiftReceiptEmail).toHaveBeenCalledTimes(1);
    expect(sendWishlistContributionEmail).not.toHaveBeenCalled();
    expect(sendWishlistItemFundedEmail).not.toHaveBeenCalled();
  });
});
