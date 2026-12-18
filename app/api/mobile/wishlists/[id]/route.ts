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
  deleteWishlistCore,
  updateWishlistCore,
} from "@/lib/wishlist/wishlist-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  const rateLimited = enforceRateLimit(request, {
    namespace: "mobile_wishlists_update",
    limit: 30,
    windowMs: 60_000,
    identifier: user!.id,
  });
  if (rateLimited) return rateLimited;

  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return apiError("Invalid wishlist id", 400);
    }

    const parsed = await parseJsonObjectBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    let status: "active" | "archived" | undefined;
    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "archived") {
        return apiError("Invalid status", 400);
      }
      status = body.status;
    }

    const result = await updateWishlistCore(user!.id, id, {
      title: typeof body.title === "string" ? body.title : undefined,
      message: typeof body.message === "string" ? body.message : undefined,
      isPublic: typeof body.isPublic === "boolean" ? body.isPublic : undefined,
      status,
    });

    if (!result.success || !result.data) {
      return apiError(
        result.error || "Could not update wishlist",
        result.status ?? 400,
      );
    }

    const { ownerUsername, ...wishlist } = result.data;
    revalidateSharePath(ownerUsername, wishlist.slug);
    invalidateMobileCachePrefix("wishlists:");
    return apiSuccess(wishlist);
  } catch (error) {
    console.error("Mobile API Update Wishlist Error:", error);
    return apiError("Failed to update wishlist", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  const rateLimited = enforceRateLimit(request, {
    namespace: "mobile_wishlists_delete",
    limit: 20,
    windowMs: 60_000,
    identifier: user!.id,
  });
  if (rateLimited) return rateLimited;

  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return apiError("Invalid wishlist id", 400);
    }

    const result = await deleteWishlistCore(user!.id, id);
    if (!result.success || !result.data) {
      return apiError(
        result.error || "Could not delete wishlist",
        result.status ?? 400,
      );
    }

    revalidateSharePath(result.data.ownerUsername, result.data.slug);
    invalidateMobileCachePrefix("wishlists:");
    return apiSuccess({ deleted: true });
  } catch (error) {
    console.error("Mobile API Delete Wishlist Error:", error);
    return apiError("Failed to delete wishlist", 500);
  }
}
