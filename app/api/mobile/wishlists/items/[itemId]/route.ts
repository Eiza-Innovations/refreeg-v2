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
import {
  deleteWishlistItemCore,
  updateWishlistItemCore,
} from "@/lib/wishlist/wishlist-item-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  const rateLimited = enforceRateLimit(request, {
    namespace: "mobile_wishlist_items_update",
    limit: 30,
    windowMs: 60_000,
    identifier: user!.id,
  });
  if (rateLimited) return rateLimited;

  try {
    const { itemId } = await params;
    if (!isUuid(itemId)) {
      return apiError("Invalid item id", 400);
    }

    const parsed = await parseJsonObjectBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const result = await updateWishlistItemCore(
      user!.id,
      itemId,
      {
        name: typeof body.name === "string" ? body.name : undefined,
        price: body.price !== undefined ? Number(body.price) : undefined,
        note: typeof body.note === "string" ? body.note : undefined,
        imageUrl:
          body.imageUrl === null
            ? null
            : typeof body.imageUrl === "string"
              ? body.imageUrl
              : undefined,
        sort_order:
          body.sort_order !== undefined ? Number(body.sort_order) : undefined,
      },
      { requireOwnedUploadKey: true },
    );

    if (!result.success || !result.data) {
      return apiError(
        result.error || "Could not update item",
        result.status ?? 400,
      );
    }

    const { ownerUsername, slug, ...item } = result.data;
    revalidateSharePath(ownerUsername, slug);
    invalidateMobileCachePrefix("wishlists:");
    return apiSuccess(item);
  } catch (error) {
    console.error("Mobile API Update Wishlist Item Error:", error);
    return apiError("Failed to update wishlist item", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  const rateLimited = enforceRateLimit(request, {
    namespace: "mobile_wishlist_items_delete",
    limit: 20,
    windowMs: 60_000,
    identifier: user!.id,
  });
  if (rateLimited) return rateLimited;

  try {
    const { itemId } = await params;
    if (!isUuid(itemId)) {
      return apiError("Invalid item id", 400);
    }

    const result = await deleteWishlistItemCore(user!.id, itemId);
    if (!result.success || !result.data) {
      return apiError(
        result.error || "Could not delete item",
        result.status ?? 400,
      );
    }

    revalidateSharePath(result.data.ownerUsername, result.data.slug);
    invalidateMobileCachePrefix("wishlists:");
    return apiSuccess({ deleted: true });
  } catch (error) {
    console.error("Mobile API Delete Wishlist Item Error:", error);
    return apiError("Failed to delete wishlist item", 500);
  }
}
