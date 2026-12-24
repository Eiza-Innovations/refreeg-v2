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
      create: jest.fn(),
      aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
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
import {
  calculateProviderFee,
  calculateServiceFee,
} from "@/lib/payments/fee-breakdown";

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
    wishlist: { status: "active", is_public: true, user: verifiedOwner },
    ...overrides,
  };
}

const unverifiedOwner = {
  ...verifiedOwner,
  subAccountCode: null,
  accountNumber: null,
  bankName: null,
};

let clientNumber = 0;
function makeRequest(payload: Record<string, unknown>) {
  const cloned = {
    ...payload,
    ...(Array.isArray(payload.subaccounts)
      ? { subaccounts: [...payload.subaccounts] }
      : {}),
  };
  return {
    json: jest.fn().mockResolvedValue(cloned),
    headers: new Headers({
      "x-simulated-client-ip": `wishlist-test-${++clientNumber}`,
    }),
  } as any;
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
    (prisma.wishlist_contributions.create as jest.Mock).mockResolvedValue({});
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.wishlist_contributions.aggregate as jest.Mock).mockResolvedValue({
      _sum: { amount: 0 },
    });
    (initializeTransaction as jest.Mock).mockResolvedValue({
      authorization_url: "https://checkout.paystack.com/abc",
      reference: "ref_1",
      access_code: "acc_1",
    });
  });

  it("charges the full amount when the item needs less and sibling items can absorb the overflow", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ price: 30000, contributed: 28000 }),
    );
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        price: 30000,
        contributed: 28000,
      },
      {
        id: "item-2",
        price: 3000,
        contributed: 0,
      },
    ]);

    const res = await post({ ...basePayload, commission: 500 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 5000,
        wishlistItemId: "item-9",
        commission: undefined,
      }),
      "paystack",
    );
  });

  it("refuses an overflow the wishlist cannot absorb, before charging", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({ price: 30000, contributed: 28000 }),
    );

    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        price: 30000,
        contributed: 28000,
      },
    ]);

    const res = await post(basePayload);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Only ₦2,000 can be given to this item.");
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

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      "This item is fully funded, kindly pick another",
    );
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("hard-refuses an overshoot when no other item can absorb it", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValue([
      {
        id: "item-9",
        price: 80000,
        contributed: 52400,
      },
    ]);

    const res = await post({ ...basePayload, amount: 30000 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Only ₦27,600 can be given to this item.");
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("refuses at the ₦500k collection cap for an unverified owner", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({
        wishlist: { status: "active", is_public: true, user: unverifiedOwner },
      }),
    );
    (prisma.wishlist_contributions.aggregate as jest.Mock).mockResolvedValue({
      _sum: { amount: 498000 },
    });

    const res = await post({ ...basePayload, amount: 3000 });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain("₦500,000 collection cap");
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("attaches the owner's paystack subaccount and recomputes fees server-side", async () => {
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    const res = await post({
      ...basePayload,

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
      itemRow({
        wishlist: { status: "active", is_public: true, user: unverifiedOwner },
      }),
    );
    (prisma.wishlist_contributions.aggregate as jest.Mock).mockResolvedValue({
      _sum: { amount: 0 },
    });

    const res = await post(basePayload);

    expect(res.status).toBe(200);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ subaccounts: [] }),
      "paystack",
    );
  });

  it("splits to an existing Flutterwave subaccount without re-creating one", async () => {
    process.env.PAYSTACK_DISABLED = "true";
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";
    try {
      (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
        itemRow({
          wishlist: {
            status: "active",
            is_public: true,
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

  it("initializes a guest gift without trusting a client-supplied account id", async () => {
    (getSessionUser as jest.Mock).mockResolvedValue(null);
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    const res = await post({
      ...basePayload,
      id: "spoofed-user",
      email: "  guest@example.com  ",
      full_name: "  Guest Giver  ",
    });

    expect(res.status).toBe(200);
    expect(initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        id: undefined,
        email: "guest@example.com",
        full_name: "Guest Giver",
      }),
      "paystack",
    );
    expect(prisma.wishlist_contributions.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        item_id: "item-9",
        status: "pending",
        paystack_reference: "ref_1",
        email: "guest@example.com",
        name: "Guest Giver",
      }),
    });
    expect(
      (prisma.wishlist_contributions.create as jest.Mock).mock.calls[0][0].data,
    ).not.toHaveProperty("user_id");
  });

  it("accepts an anonymous guest with no name and keeps their receipt email", async () => {
    (getSessionUser as jest.Mock).mockResolvedValue(null);
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );

    const res = await post({
      ...basePayload,
      full_name: "",
      isAnonymous: true,
    });

    expect(res.status).toBe(200);
    expect(prisma.wishlist_contributions.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        is_anonymous: true,
        name: null,
        email: basePayload.email,
      }),
    });
  });

  it.each([
    { email: "not-an-email" },
    { full_name: "" },
    { full_name: "a".repeat(121) },
    { message: "a".repeat(281) },
    { isAnonymous: "false" },
    { amount: 100.001 },
  ])("rejects invalid guest fields: %j", async (invalid) => {
    (getSessionUser as jest.Mock).mockResolvedValue(null);
    const res = await post({ ...basePayload, ...invalid });
    expect(res.status).toBe(400);
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it.each([
    { is_public: false, deleted_at: null },
    { is_public: true, deleted_at: new Date() },
  ])("blocks guests from inaccessible wishlists: %j", async (visibility) => {
    (getSessionUser as jest.Mock).mockResolvedValue(null);
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow({
        wishlist: { status: "active", user: verifiedOwner, ...visibility },
      }),
    );
    const res = await post(basePayload);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Wishlist not found.");
    expect(initializeTransaction).not.toHaveBeenCalled();
  });

  it("does not release a checkout link if the pending intent cannot be saved", async () => {
    (getSessionUser as jest.Mock).mockResolvedValue(null);
    (prisma.wishlist_items.findUnique as jest.Mock).mockResolvedValue(
      itemRow(),
    );
    (prisma.wishlist_contributions.create as jest.Mock).mockRejectedValueOnce(
      new Error("database unavailable"),
    );

    const res = await post(basePayload);

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("intent_unavailable");
    expect(res.body.data).toBeUndefined();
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
