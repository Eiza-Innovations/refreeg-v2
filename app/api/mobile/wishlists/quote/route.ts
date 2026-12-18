import { NextRequest } from "next/server";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  apiError,
  apiSuccess,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { isUuid } from "@/lib/uuid";
import { quoteWishlistGiftCore } from "@/lib/wishlist/wishlist-item-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(request: NextRequest) {
  const rateLimited = enforceRateLimit(request, {
    namespace: "mobile_wishlists_quote",
    limit: 60,
    windowMs: 60_000,
  });
  if (rateLimited) return rateLimited;

  try {
    const parsed = await parseJsonObjectBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const wishlistItemId =
      typeof body.wishlistItemId === "string" ? body.wishlistItemId.trim() : "";
    if (!wishlistItemId || !isUuid(wishlistItemId)) {
      return apiError("Invalid wishlistItemId", 400);
    }

    const amount = Number(body.amount);
    const isInternational = Boolean(body.isInternational);
    const result = await quoteWishlistGiftCore(
      wishlistItemId,
      amount,
      isInternational,
    );

    if (!result.success) {
      return apiError(
        result.error || "Could not quote this wishlist gift",
        result.status ?? 400,
      );
    }

    return apiSuccess(result.data);
  } catch (error) {
    console.error("Mobile API Wishlist Quote Error:", error);
    return apiError("Failed to quote wishlist gift", 500);
  }
}
