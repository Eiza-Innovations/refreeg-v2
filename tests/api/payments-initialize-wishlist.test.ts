jest.mock("next/server", () => ({
  NextResponse: {
    json: jest.fn().mockImplementation((body, init) => {
      return {
        json: async () => body,
        status: init?.status || 200,
      };
    }),
  },
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    wishlist_items: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    wishlist_contributions: {
      aggregate: jest.fn(),
      groupBy: jest.fn().mockResolvedValue([]),
    },
  },
}));

jest.mock("@/services/flutterwave", () => ({
  __esModule: true,
  default: {
    listBanks: jest.fn(),
    getBankCode: jest.fn(),
    createSubaccount: jest.fn(),
    findSubaccountByAccountNumber: jest.fn(),
    initializeTransaction: jest.fn(),
  },
}));

jest.mock("@/services/payment-provider", () => ({
  initializeTransaction: jest.fn(),
}));

jest.mock("@/lib/auth/session-user", () => ({
  getSessionUser: jest.fn(),
}));

import { getSessionUser } from "@/lib/auth/session-user";

import { POST } from "@/app/api/payments/initialize/route";
import { prisma } from "@/lib/prisma";
import Flutterwave from "@/services/flutterwave";
import { initializeTransaction } from "@/services/payment-provider";
import { calculateProviderFee, calculateServiceFee } from "@/lib/utils";

const verifiedOwner = {
  id: "owner-1",
  fullName: "Nomso Okeke",
  username: "nomso",
  email: "nomso@example.com",
  subAccountCode: "ACCT_paystack_1",
  flutterwaveSubAccountId: null,
  accountNumber: "1234567890",
  bankName: "Access Bank",
};

function itemRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "item-9",
    name: "Study desk",
    wishlist_id: "w-1",
    price: 80000,
    contributed: 52400,
    funded_at: null,
    wishlist: { status: "active", user: verifiedOwner },
    ...overrides,
  };
}

const unverifiedOwner = { ...verifiedOwner, subAccountCode: null };

function makeRequest(payload: Record<string, unknown>) {
  return { json: jest.fn().mockResolvedValue(payload) } as any;
}

async function post(payload: Record<string, unknown>) {
  const res = await POST(makeRequest(payload));
  return { status: res.status, body: await res.json() };
}

const basePayload = {
  amount: 5000,
  email: "giver@example.com",
  wishlistItemId: "item-9",
  id: "giver-1",
  full_name: "Adaeze",
  paymentProvider: "paystack",
  subaccounts: [],
  message: "Merry Christmas!",
  isAnonymous: false,
  callbackUrl: "https://refreeg.com/nomso/christmas/received",
};

describe("POST /api/payments/initialize — wishlist gifts", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getSessionUser as jest.Mock).mockResolvedValue({ id: "giver-1" });
    (initializeTransaction as jest.Mock).mockResolvedValue({
      authorization_url: "https://checkout.paystack.com/abc",
      reference: "ref_1",
      access_code: "acc_1",
    });
  });

  it("proposes an overflow split instead of charging when the item needs less", async () => {
    // The item needs ₦2,000; the gift is ₦5,000; a sibling can take ₦3,000.
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ price: 30000, contributed: 28000 }),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        name: "Study desk",
        price: 30000,
        contributed: 28000,
        wishlist_id: "w-1",
      },
      {
        id: "item-2",
        name: "Generator",
        price: 3000,
        contributed: 0,
        wishlist_id: "w-1",
      },
    ]);

    const res = await post(basePayload);

    expect(res.status).toBe(200);
    expect(res.body.code).toBe("overflow_split");
    expect(res.body.quote).toEqual({
      parts: [
        { itemId: "item-9", itemName: "Study desk", amount: 2000 },
        { itemId: "item-2", itemName: "Generator", amount: 3000 },
      ],
      residue: 0,
      capacity: 5000,
    });
    // No charge happens until the giver confirms the split.
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("charges the full amount once the giver confirms the split", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ price: 30000, contributed: 28000 }),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        name: "Study desk",
        price: 30000,
        contributed: 28000,
        wishlist_id: "w-1",
      },
      {
        id: "item-2",
        name: "Generator",
        price: 3000,
        contributed: 0,
        wishlist_id: "w-1",
      },
    ]);

    const res = await post({ ...basePayload, confirmSplit: true });

    expect(res.status).toBe(200);
    // The FULL ₦5,000 is charged once; fees stay calculated on the full charge.
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 5000, confirmSplit: true }),
      "paystack",
    );
  });

  it("refuses an overflow the wishlist cannot absorb, before charging", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ price: 30000, contributed: 28000 }),
    );
    // No other open items: the wishlist can only take ₦2,000 more.
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        name: "Study desk",
        price: 30000,
        contributed: 28000,
        wishlist_id: "w-1",
      },
    ]);

    const res = await post(basePayload);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe(
      "This item only needs ₦2,000 more and this wishlist can only take ₦2,000 more in total right now.",
    );
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("rejects a payload that targets neither a cause nor a wishlist item", async () => {
    const res = await post({ amount: 5000, email: "giver@example.com" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Missing required fields");
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("rejects an ambiguous payload targeting both ledgers", async () => {
    const res = await post({
      ...basePayload,
      causeId: "cause-1",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Ambiguous payment target");
  });

  it("refuses a funded item with the guard's message", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ funded_at: new Date() }),
    );

    const res = await post(basePayload);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("This item is already fully funded.");
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("hard-refuses an overshoot when no other item can absorb it", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );
    // No open siblings: the wishlist's total room equals the item's own.
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        name: "Study desk",
        price: 80000,
        contributed: 52400,
        wishlist_id: "w-1",
      },
    ]);

    const res = await post({ ...basePayload, amount: 30000 });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe(
      "This item only needs ₦27,600 more and this wishlist can only take ₦27,600 more in total right now.",
    );
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("refuses at the ₦500k collection cap for an unverified owner", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );
    (prisma.wishlist_contributions.groupBy as jest.Mock).mockResolvedValue([
      { parent_reference: null, _sum: { amount: 498000 } },
    ]);

    const res = await post({ ...basePayload, amount: 3000 });

    expect(res.status).toBe(403);
    expect(res.body.error).toContain("₦500,000 collection cap");
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("attaches the owner's paystack subaccount and recomputes fees server-side", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    const res = await post({
      ...basePayload,
      // Spoofed numbers from a tampered client must be replaced.
      serviceFee: 99999,
      providerFee: 1,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 5000,
        wishlistItemId: "item-9",
        callbackUrl: basePayload.callbackUrl,
        serviceFee: calculateServiceFee(5000),
        providerFee: calculateProviderFee(5000, "paystack"),
        subaccounts: [{ subaccount: "ACCT_paystack_1", share: 500000 }],
      }),
      "paystack",
    );
  });

  it("splits to the platform account when the owner has no payout details", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ wishlist: { status: "active", user: unverifiedOwner } }),
    );
    // groupBy (the split-aware cap aggregate) defaults to empty per test —
    // set it explicitly so no earlier test's value leaks in.
    (prisma.wishlist_contributions.groupBy as jest.Mock).mockResolvedValue([
      { parent_reference: null, _sum: { amount: 0 } },
    ]);

    const res = await post(basePayload);

    expect(res.status).toBe(200);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ subaccounts: [] }),
      "paystack",
    );
  });

  it("splits to an existing Flutterwave subaccount without re-creating one", async () => {
    // Flutterwave is fallback-only: these cases run with Paystack down.
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";
    try {
      (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
        itemRow({
          wishlist: {
            status: "active",
            user: {
              ...verifiedOwner,
              flutterwaveSubAccountId: "RS_flw_existing",
            },
          },
        }),
      );

      const res = await post({
        ...basePayload,
        paymentProvider: "flutterwave",
      });

      expect(res.status).toBe(200);
      expect(Flutterwave.createSubaccount).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(initializeTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          subaccounts: [{ subaccount: "RS_flw_existing", share: 500000 }],
        }),
        "flutterwave",
      );
    } finally {
      delete process.env.PAYSTACK_DISABLED;
      delete process.env.FLUTTERWAVE_SECRET_KEY;
    }
  });

  it("JIT-creates the Flutterwave subaccount for a paystack-verified owner", async () => {
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";
    try {
      (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
        itemRow(),
      );
      (Flutterwave.getBankCode as jest.Mock).mockResolvedValue("044");
      (Flutterwave.createSubaccount as jest.Mock).mockResolvedValue({
        subaccount_id: "RS_flw_new",
      });

      const res = await post({
        ...basePayload,
        paymentProvider: "flutterwave",
      });

      expect(res.status).toBe(200);
      expect(Flutterwave.createSubaccount).toHaveBeenCalledWith(
        expect.objectContaining({
          account_number: "1234567890",
          business_name: "Nomso Okeke",
        }),
      );
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "owner-1" },
          data: { flutterwaveSubAccountId: "RS_flw_new" },
        }),
      );
      expect(initializeTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          subaccounts: [{ subaccount: "RS_flw_new", share: 500000 }],
        }),
        "flutterwave",
      );
    } finally {
      delete process.env.PAYSTACK_DISABLED;
      delete process.env.FLUTTERWAVE_SECRET_KEY;
    }
  });

  it("refuses a wishlist gift from a signed-out visitor", async () => {
    (getSessionUser as jest.Mock).mockResolvedValue(null);

    const res = await post(basePayload);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("auth_required");
    expect(res.body.error).toBe("Sign in to give to a wishlist.");
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("binds the gift to the session user, not the client-sent id", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    const res = await post({ ...basePayload, id: "spoofed-user" });

    expect(res.status).toBe(200);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ id: "giver-1" }),
      "paystack",
    );
  });

  it("never consults the cause tables on the wishlist path", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    await post(basePayload);

    expect(prisma.cause.findUnique).not.toHaveBeenCalled();
  });
});
