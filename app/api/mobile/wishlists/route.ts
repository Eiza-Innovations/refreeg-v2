import { NextRequest } from "next/server";
import {
  invalidateMobileCachePrefix,
  withMobileCache,
} from "@/lib/api/mobile-cache";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  apiError,
  apiPaginated,
  apiSuccess,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import {
  createWishlistCore,
  listDiscoverableWishlistsCore,
} from "@/lib/wishlist/wishlist-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "12", 10);
    const rawOffset = Number.parseInt(searchParams.get("offset") || "0", 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 1), 24)
      : 12;
    const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;
    const sort =
      searchParams.get("sort") === "popular" ? "popular" : "newest";

    const { wishlists, total } = await withMobileCache(
      `wishlists:discover:${sort}:${limit}:${offset}`,
      60_000,
      () => listDiscoverableWishlistsCore(limit, offset, sort),
    );

    return apiPaginated(wishlists, total, limit, offset);
  } catch (error) {
    console.error("Mobile API List Wishlists Error:", error);
    return apiError("Failed to load wishlists", 500);
  }
}

export async function POST(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  const rateLimited = enforceRateLimit(request, {
    namespace: "mobile_wishlists_create",
    limit: 15,
    windowMs: 60_000,
    identifier: user!.id,
  });
  if (rateLimited) return rateLimited;

  try {
    const parsed = await parseJsonObjectBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const result = await createWishlistCore(user!.id, {
      title: typeof body.title === "string" ? body.title : "",
      message: typeof body.message === "string" ? body.message : undefined,
      isPublic: typeof body.isPublic === "boolean" ? body.isPublic : undefined,
    });

    if (!result.success) {
      return apiError(
        result.error || "Could not create wishlist",
        result.status ?? 400,
      );
    }

    invalidateMobileCachePrefix("wishlists:");
    return apiSuccess(result.data, 201);
  } catch (error) {
    console.error("Mobile API Create Wishlist Error:", error);
    return apiError("Failed to create wishlist", 500);
  }
}
