/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { createWishlistPaymentIntentCore } from "@/lib/wishlist/wishlist-payment-intent";
import { POST as INITIALIZE } from "@/app/api/mobile/payments/initialize/route";
import { GET as VERIFY_GET } from "@/app/api/mobile/payments/verify/route";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { prisma } from "@/lib/prisma";
import { assertWishlistAcceptingGifts } from "@/lib/wishlist/giving";
import Paystack from "@/services/paystack";

jest.mock("@/lib/api/rate-limit", () => ({
  enforceRateLimit: jest.fn(() => null),
}));
jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));
jest.mock("@/lib/wishlist/giving", () => {
  const actual = jest.requireActual("@/lib/wishlist/giving");
  return {
    ...actual,
    assertWishlistAcceptingGifts: jest.fn(),
  };
});
jest.mock("@/lib/wishlist/wishlist-payment-intent", () => ({
  createWishlistPaymentIntentCore: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/services/paystack", () => ({
  __esModule: true,
  default: {
    initializeTransaction: jest.fn(),
    verifyTransactionFull: jest.fn(),
  },
}));
jest.mock("@/lib/payments/paystack-charge-processing", () => ({
  processSuccessfulCharge: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findUnique: jest.fn() },
    donation: { findFirst: jest.fn() },
    wishlist_contributions: { findFirst: jest.fn() },
  },
}));

const authMock = authenticateMobileRequest as jest.Mock;
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const WISHLIST_ID = "11111111-1111-4111-8111-111111111111";

describe("Mobile Wishlist Payments (initialize & verify)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects unauthenticated wishlist payment initialization with 401", async () => {
    const req = new NextRequest(
      "http://localhost/api/mobile/payments/initialize",
      {
        method: "POST",
        body: JSON.stringify({
          wishlistItemId: ITEM_ID,
          amount: 5000,
          email: "giver@example.com",
        }),
      },
    );

    const res = await INITIALIZE(req);
    expect(res.status).toBe(401);
  });

  it("rejects invalid email and mutually exclusive causeId + wishlistItemId with 400", async () => {
    authMock.mockResolvedValue({
      user: { id: "user-1", email: "giver@example.com", fullName: "Ada Giver" },
    });

    const badEmailRes = await INITIALIZE(
      new NextRequest("http://localhost/api/mobile/payments/initialize", {
        method: "POST",
        headers: { authorization: "Bearer jwt" },
        body: JSON.stringify({
          wishlistItemId: ITEM_ID,
          amount: 5000,
          email: "not-an-email",
        }),
      }),
    );
    expect(badEmailRes.status).toBe(400);

    const bothIdsRes = await INITIALIZE(
      new NextRequest("http://localhost/api/mobile/payments/initialize", {
        method: "POST",
        headers: { authorization: "Bearer jwt" },
        body: JSON.stringify({
          causeId: WISHLIST_ID,
          wishlistItemId: ITEM_ID,
          amount: 5000,
          email: "giver@example.com",
        }),
      }),
    );
    expect(bothIdsRes.status).toBe(400);
  });

  it("initializes Paystack with wishlist commission, subaccount, and saved intent", async () => {
    authMock.mockResolvedValue({
      user: { id: "user-1", email: "giver@example.com", fullName: "Ada Giver" },
    });
    (assertWishlistAcceptingGifts as jest.Mock).mockResolvedValueOnce({
      owner: {
        id: "owner-1",
        fullName: "Creator",
        username: "creator",
        email: "creator@example.com",
        subAccountCode: "ACCT_CREATOR",
        flutterwaveSubAccountId: null,
        accountNumber: "0123456789",
        bankName: "GTBank",
      },
      quote: {
        parts: [{ itemId: ITEM_ID, itemName: "Laptop", gross: 500000 }],
        grossTotal: 5000,
        netTotal: 4750,
        commissionTotal: 250,
        residue: 0,
        capacity: 10000,
        wishlistId: WISHLIST_ID,
        targetItemId: ITEM_ID,
        pricingVersion: 3,
      },
    });
    (Paystack.initializeTransaction as jest.Mock).mockResolvedValueOnce({
      authorization_url: "https://checkout.paystack.com/xyz",
      access_code: "xyz",
      reference: "ref-wl-1",
    });

    const req = new NextRequest(
      "http://localhost/api/mobile/payments/initialize",
      {
        method: "POST",
        headers: { authorization: "Bearer jwt" },
        body: JSON.stringify({
          wishlistItemId: ITEM_ID,
          amount: 5000,
          tipAmount: 500, // Ignored for wishlists
          email: "giver@example.com",
          message: "Happy birthday!",
        }),
      },
    );

    const res = await INITIALIZE(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.reference).toBe("ref-wl-1");
    expect(json.data.breakdown.tipAmount).toBe(0);
    expect(json.data.splits).toEqual([
      { itemId: ITEM_ID, itemName: "Laptop", amount: 5000 },
    ]);

    expect(Paystack.initializeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        wishlistItemId: ITEM_ID,
        commission: 250,
        tipAmount: 0,
        subaccounts: [{ subaccount: "ACCT_CREATOR", share: 500000 }],
      }),
    );
    expect(createWishlistPaymentIntentCore).toHaveBeenCalledWith(
      "ref-wl-1",
      expect.objectContaining({
        itemId: ITEM_ID,
        userId: "user-1",
        amount: 5000,
      }),
      { throwOnError: true },
    );
  });

  it("GET /api/mobile/payments/verify returns wishlistGift with overflow splits", async () => {
    (Paystack.verifyTransactionFull as jest.Mock).mockResolvedValueOnce({
      status: "success",
      channel: "card",
      amount: 528000,
    });
    (processSuccessfulCharge as jest.Mock).mockResolvedValueOnce({
      ok: true,
      reason: "wishlist_contribution_created",
    });
    (prisma.donation.findFirst as jest.Mock).mockResolvedValueOnce(null);
    (
      prisma.wishlist_contributions.findFirst as jest.Mock
    ).mockResolvedValueOnce({
      amount: 5000,
      name: "Ada Giver",
      is_anonymous: false,
      created_at: new Date("2026-12-01T00:00:00Z"),
      item: {
        name: "Laptop",
        wishlist: {
          title: "Tech Setup",
          slug: "tech-setup",
          user: { username: "creator" },
        },
      },
      allocations: [
        { gross: 3000, item: { name: "Laptop" } },
        { gross: 2000, item: { name: "Monitor" } },
      ],
    });

    const req = new NextRequest(
      "http://localhost/api/mobile/payments/verify?reference=ref-wl-1",
    );
    const res = await VERIFY_GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.verified).toBe(true);
    expect(json.data.donation).toBeNull();
    expect(json.data.wishlistGift).toEqual({
      itemName: "Laptop",
      amount: 5000,
      giverName: "Ada Giver",
      wishlistTitle: "Tech Setup",
      sharePath: "/creator/w/tech-setup",
      createdAt: "2026-12-01T00:00:00.000Z",
      splits: [
        { itemName: "Laptop", amount: 3000 },
        { itemName: "Monitor", amount: 2000 },
      ],
    });
  });
});
