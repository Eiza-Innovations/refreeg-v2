import { NextRequest } from "next/server";
import { invalidateMobileCachePrefix } from "@/lib/api/mobile-cache";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  apiError,
  apiSuccess,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { isUuid } from "@/lib/uuid";
import { revalidateSharePath } from "@/lib/wishlist/payout.server";
import { addWishlistItemCore } from "@/lib/wishlist/wishlist-item-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  const rateLimited = enforceRateLimit(request, {
    namespace: "mobile_wishlist_items_create",
    limit: 30,
    windowMs: 60_000,
    identifier: user!.id,
  });
  if (rateLimited) return rateLimited;

  try {
    const { id: wishlistId } = await params;
    if (!isUuid(wishlistId)) {
      return apiError("Invalid wishlist id", 400);
    }

    const parsed = await parseJsonObjectBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const rawPrice = Number(body.price);
    const result = await addWishlistItemCore(
      user!.id,
      wishlistId,
      {
        name: typeof body.name === "string" ? body.name : "",
        price: rawPrice,
        note: typeof body.note === "string" ? body.note : undefined,
        imageUrl: typeof body.imageUrl === "string" ? body.imageUrl : null,
      },
      { requireOwnedUploadKey: true },
    );

    if (!result.success || !result.data) {
      return apiError(
        result.error || "Could not add item",
        result.status ?? 400,
      );
    }

    const { ownerUsername, slug, ...item } = result.data;
    revalidateSharePath(ownerUsername, slug);
    invalidateMobileCachePrefix("wishlists:");
    return apiSuccess(item, 201);
  } catch (error) {
    console.error("Mobile API Add Wishlist Item Error:", error);
    return apiError("Failed to add wishlist item", 500);
  }
}
