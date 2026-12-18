/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import {
  DELETE as DELETE_WISHLIST,
  PATCH as PATCH_WISHLIST,
} from "@/app/api/mobile/wishlists/[id]/route";
import { GET as GET_DETAIL } from "@/app/api/mobile/wishlists/[id]/[slug]/route";
import { POST as ADD_ITEM } from "@/app/api/mobile/wishlists/[id]/items/route";
import { GET as GET_READINESS } from "@/app/api/mobile/wishlists/readiness/route";
import {
  GET as GET_LIST,
  POST as CREATE_WISHLIST,
} from "@/app/api/mobile/wishlists/route";
import { POST as QUOTE_GIFT } from "@/app/api/mobile/wishlists/quote/route";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { prisma } from "@/lib/prisma";
import { assertWishlistAcceptingGifts } from "@/lib/wishlist/giving";

jest.mock("@/lib/api/rate-limit", () => ({
  enforceRateLimit: jest.fn(() => null),
}));
jest.mock("@/lib/auth/mobile-auth", () => ({
  authenticateMobileRequest: jest.fn(),
}));
jest.mock("@/lib/wishlist/payout.server", () => ({
  revalidateSharePath: jest.fn(),
}));
jest.mock("@/lib/wishlist/owner-verification", () => ({
  getWishlistOwnerVerification: jest.fn(),
}));
jest.mock("@/lib/wishlist/giving", () => {
  const actual = jest.requireActual("@/lib/wishlist/giving");
  return {
    ...actual,
    assertWishlistAcceptingGifts: jest.fn(),
    wishlistGiftDonorFilter: jest.fn(),
  };
});
jest.mock("@/lib/wishlists/remove-wishlist", () => {
  const actual = jest.requireActual("@/lib/wishlists/remove-wishlist");
  return {
    ...actual,
    removeWishlist: jest.fn().mockResolvedValue(undefined),
  };
});
jest.mock("@/lib/prisma", () => {
  const mockPrisma = {
    $transaction: jest.fn(),
    user: { findUnique: jest.fn(), findFirst: jest.fn() },
    wishlists: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    wishlist_items: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    wishlist_contributions: {
      findMany: jest.fn(),
      count: jest.fn(),
      deleteMany: jest.fn(),
    },
    bookmark: { deleteMany: jest.fn() },
  };
  mockPrisma.$transaction.mockImplementation(
    (fn: (tx: typeof mockPrisma) => unknown) => fn(mockPrisma),
  );
  return { prisma: mockPrisma };
});

const authMock = authenticateMobileRequest as jest.Mock;
const { getWishlistOwnerVerification } = jest.requireMock(
  "@/lib/wishlist/owner-verification",
) as { getWishlistOwnerVerification: jest.Mock };

const WISHLIST_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";

describe("Mobile Wishlists API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.$transaction as jest.Mock).mockImplementation(
      (fn: (tx: typeof prisma) => unknown) => fn(prisma),
    );
  });

  it("GET /api/mobile/wishlists returns paginated discoverable wishlists", async () => {
    (prisma.wishlists.findMany as jest.Mock).mockResolvedValue([
      {
        id: WISHLIST_ID,
        title: "School Supplies",
        slug: "school-supplies",
        created_at: new Date("2026-12-01T00:00:00Z"),
        user: { username: "ada", displayName: "Ada", fullName: "Ada Lovelace" },
        items: [
          {
            price: 10000,
            contributed: 5000,
            funded_at: null,
            image_url: "uploads/wishlist-items/u/img.jpg",
            funding_target: 10000,
            commission_amount: 500,
            net_allocated: 4750,
            sort_order: 0,
          },
        ],
      },
    ]);
    (prisma.wishlists.count as jest.Mock).mockResolvedValue(1);

    const req = new NextRequest(
      "http://localhost/api/mobile/wishlists?limit=10&offset=0",
    );
    const res = await GET_LIST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data).toHaveLength(1);
    expect(json.data[0]).toMatchObject({
      id: WISHLIST_ID,
      ownerUsername: "ada",
      contributed_total: 5000,
      target_total: 10000,
    });
    expect(json.meta).toEqual({ total: 1, limit: 10, offset: 0 });
  });

  it("GET /api/mobile/wishlists?sort=popular ranks funded wishlists before newer empty ones", async () => {
    (prisma.wishlists.findMany as jest.Mock).mockResolvedValue([
      {
        id: "wl-empty-new",
        title: "Brand New Empty",
        slug: "brand-new-empty",
        created_at: new Date("2026-12-18T00:00:00Z"),
        user: { username: "newbie", displayName: "Newbie", fullName: "Newbie" },
        items: [
          {
            price: 10000,
            contributed: 0,
            funded_at: null,
            image_url: "uploads/wishlist-items/u/a.jpg",
            funding_target: 10000,
            commission_amount: 0,
            net_allocated: 0,
            sort_order: 0,
          },
        ],
      },
      {
        id: "wl-funded-older",
        title: "Funded Older",
        slug: "funded-older",
        created_at: new Date("2026-12-10T00:00:00Z"),
        user: { username: "ada", displayName: "Ada", fullName: "Ada Lovelace" },
        items: [
          {
            price: 10000,
            contributed: 8000,
            funded_at: null,
            image_url: "uploads/wishlist-items/u/b.jpg",
            funding_target: 10000,
            commission_amount: 400,
            net_allocated: 7600,
            sort_order: 0,
          },
        ],
      },
    ]);
    (prisma.wishlists.count as jest.Mock).mockResolvedValue(2);

    const req = new NextRequest(
      "http://localhost/api/mobile/wishlists?limit=6&offset=0&sort=popular",
    );
    const res = await GET_LIST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.map((w: { id: string }) => w.id)).toEqual([
      "wl-funded-older",
      "wl-empty-new",
    ]);
  });

  it("GET /api/mobile/wishlists/readiness returns user payout & KYC status", async () => {
    authMock.mockResolvedValue({ user: { id: USER_ID } });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      username: "ada",
      isVerified: true,
      subAccountCode: "ACCT_123",
      accountType: "individual",
    });
    getWishlistOwnerVerification.mockResolvedValue({
      isVerified: true,
      block: null,
    });

    const req = new NextRequest(
      "http://localhost/api/mobile/wishlists/readiness",
      {
        headers: { authorization: "Bearer jwt" },
      },
    );
    const res = await GET_READINESS(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data).toEqual({
      signedIn: true,
      username: "ada",
      payoutState: "ready",
      kycVerified: true,
      bankAdded: true,
      blockMessage: null,
    });
  });

  it("POST /api/mobile/wishlists blocks creation when username or bank is missing and creates when ready", async () => {
    authMock.mockResolvedValue({ user: { id: USER_ID } });
    (prisma.user.findUnique as jest.Mock).mockResolvedValueOnce({
      username: null,
      isVerified: true,
      subAccountCode: "ACCT_123",
      accountType: "individual",
    });

    const blockedRes = await CREATE_WISHLIST(
      new NextRequest("http://localhost/api/mobile/wishlists", {
        method: "POST",
        headers: { authorization: "Bearer jwt" },
        body: JSON.stringify({ title: "Birthday List" }),
      }),
    );
    expect(blockedRes.status).toBe(403);

    (prisma.user.findUnique as jest.Mock).mockResolvedValueOnce({
      username: "ada",
      isVerified: true,
      subAccountCode: "ACCT_123",
      accountType: "individual",
    });
    getWishlistOwnerVerification.mockResolvedValueOnce({
      isVerified: true,
      block: null,
    });
    (prisma.wishlists.findFirst as jest.Mock).mockResolvedValueOnce(null);
    (prisma.wishlists.create as jest.Mock).mockResolvedValueOnce({
      id: WISHLIST_ID,
      user_id: USER_ID,
      title: "Birthday List",
      slug: "birthday-list",
      message: null,
      status: "active",
      is_public: true,
      created_at: new Date("2026-12-01T00:00:00Z"),
      updated_at: new Date("2026-12-01T00:00:00Z"),
    });

    const okRes = await CREATE_WISHLIST(
      new NextRequest("http://localhost/api/mobile/wishlists", {
        method: "POST",
        headers: { authorization: "Bearer jwt" },
        body: JSON.stringify({ title: "Birthday List" }),
      }),
    );
    expect(okRes.status).toBe(201);
    const json = await okRes.json();
    expect(json.data.slug).toBe("birthday-list");
  });

  it("POST /api/mobile/wishlists/[id]/items enforces mandatory photo and 8-item cap", async () => {
    authMock.mockResolvedValue({ user: { id: USER_ID } });

    const noPhotoRes = await ADD_ITEM(
      new NextRequest(
        `http://localhost/api/mobile/wishlists/${WISHLIST_ID}/items`,
        {
          method: "POST",
          headers: { authorization: "Bearer jwt" },
          body: JSON.stringify({ name: "Laptop", price: 50000 }),
        },
      ),
      { params: Promise.resolve({ id: WISHLIST_ID }) },
    );
    expect(noPhotoRes.status).toBe(400);

    (prisma.wishlists.findFirst as jest.Mock).mockResolvedValueOnce({
      id: WISHLIST_ID,
      slug: "birthday-list",
      user: { username: "ada" },
    });
    (prisma.wishlist_items.findMany as jest.Mock).mockResolvedValueOnce(
      Array.from({ length: 8 }, (_, idx) => ({
        id: `i-${idx}`,
        sort_order: idx,
      })),
    );

    const capRes = await ADD_ITEM(
      new NextRequest(
        `http://localhost/api/mobile/wishlists/${WISHLIST_ID}/items`,
        {
          method: "POST",
          headers: { authorization: "Bearer jwt" },
          body: JSON.stringify({
            name: "9th Item",
            price: 5000,
            imageUrl: `uploads/wishlist-items/${USER_ID}/photo.jpg`,
          }),
        },
      ),
      { params: Promise.resolve({ id: WISHLIST_ID }) },
    );
    expect(capRes.status).toBe(400);
  });

  it("DELETE /api/mobile/wishlists/[id] returns 409 when gifts exist and soft-deletes otherwise", async () => {
    authMock.mockResolvedValue({ user: { id: USER_ID } });
    (prisma.wishlists.findFirst as jest.Mock).mockResolvedValue({
      id: WISHLIST_ID,
      slug: "birthday-list",
      user: { username: "ada" },
    });
    (prisma.wishlist_contributions.count as jest.Mock).mockResolvedValueOnce(2);

    const conflictRes = await DELETE_WISHLIST(
      new NextRequest(`http://localhost/api/mobile/wishlists/${WISHLIST_ID}`, {
        method: "DELETE",
        headers: { authorization: "Bearer jwt" },
      }),
      { params: Promise.resolve({ id: WISHLIST_ID }) },
    );
    expect(conflictRes.status).toBe(409);

    (prisma.wishlist_contributions.count as jest.Mock).mockResolvedValueOnce(0);
    const okRes = await DELETE_WISHLIST(
      new NextRequest(`http://localhost/api/mobile/wishlists/${WISHLIST_ID}`, {
        method: "DELETE",
        headers: { authorization: "Bearer jwt" },
      }),
      { params: Promise.resolve({ id: WISHLIST_ID }) },
    );
    expect(okRes.status).toBe(200);
  });

  it("PATCH /api/mobile/wishlists/[id] archives a wishlist", async () => {
    authMock.mockResolvedValue({ user: { id: USER_ID } });
    (prisma.wishlists.findFirst as jest.Mock).mockResolvedValueOnce({
      id: WISHLIST_ID,
      user: { username: "ada" },
    });
    (prisma.wishlists.update as jest.Mock).mockResolvedValueOnce({
      id: WISHLIST_ID,
      user_id: USER_ID,
      title: "Birthday List",
      slug: "birthday-list",
      message: null,
      status: "archived",
      is_public: true,
      created_at: new Date("2026-12-01T00:00:00Z"),
      updated_at: new Date("2026-12-01T00:00:00Z"),
    });

    const res = await PATCH_WISHLIST(
      new NextRequest(`http://localhost/api/mobile/wishlists/${WISHLIST_ID}`, {
        method: "PATCH",
        headers: { authorization: "Bearer jwt" },
        body: JSON.stringify({ status: "archived" }),
      }),
      { params: Promise.resolve({ id: WISHLIST_ID }) },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.status).toBe("archived");
  });

  it("POST /api/mobile/wishlists/quote returns overflow split plan and fee breakdown", async () => {
    (assertWishlistAcceptingGifts as jest.Mock).mockResolvedValueOnce({
      quote: {
        parts: [
          { itemId: ITEM_ID, itemName: "Books", gross: 500000 },
          {
            itemId: "44444444-4444-4444-8444-444444444444",
            itemName: "Bag",
            gross: 250000,
          },
        ],
        grossTotal: 7500,
        netTotal: 7125,
        commissionTotal: 375,
        residue: 0,
        capacity: 15000,
      },
    });

    const res = await QUOTE_GIFT(
      new NextRequest("http://localhost/api/mobile/wishlists/quote", {
        method: "POST",
        body: JSON.stringify({ wishlistItemId: ITEM_ID, amount: 7500 }),
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.quote.parts).toHaveLength(2);
    expect(json.data.breakdown.commission).toBe(375);
    expect(json.data.breakdown.total).toBeGreaterThan(7500);
  });

  it("GET /api/mobile/wishlists/[username]/[slug] hides private wishlists from non-owners", async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: USER_ID,
      username: "ada",
      displayName: "Ada",
      fullName: "Ada Lovelace",
      profilePhoto: null,
      isVerified: true,
      subAccountCode: "ACCT_123",
    });
    (prisma.wishlists.findFirst as jest.Mock).mockResolvedValue({
      id: WISHLIST_ID,
      user_id: USER_ID,
      title: "Private List",
      slug: "private-list",
      message: null,
      status: "active",
      is_public: false,
      created_at: new Date("2026-12-01T00:00:00Z"),
      updated_at: new Date("2026-12-01T00:00:00Z"),
      items: [],
    });

    const nonOwnerRes = await GET_DETAIL(
      new NextRequest("http://localhost/api/mobile/wishlists/ada/private-list"),
      { params: Promise.resolve({ id: "ada", slug: "private-list" }) },
    );
    expect(nonOwnerRes.status).toBe(404);

    authMock.mockResolvedValueOnce({ user: { id: USER_ID } });
    (prisma.wishlist_contributions.findMany as jest.Mock).mockResolvedValueOnce(
      [],
    );
    const ownerRes = await GET_DETAIL(
      new NextRequest(
        "http://localhost/api/mobile/wishlists/ada/private-list",
        {
          headers: { authorization: "Bearer jwt" },
        },
      ),
      { params: Promise.resolve({ id: "ada", slug: "private-list" }) },
    );
    expect(ownerRes.status).toBe(200);
    const json = await ownerRes.json();
    expect(json.data.viewerIsOwner).toBe(true);
  });
});
