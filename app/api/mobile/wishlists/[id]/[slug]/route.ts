import { NextRequest } from "next/server";
import { apiError, apiSuccess, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { getWishlistByUsernameAndSlugCore } from "@/lib/wishlist/wishlist-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; slug: string }> },
) {
  try {
    const { id: username, slug } = await params;
    let cleanUsername: string;
    let cleanSlug: string;
    try {
      cleanUsername = decodeURIComponent(username || "").trim();
      cleanSlug = decodeURIComponent(slug || "").trim();
    } catch {
      return apiError("Invalid username or wishlist slug", 400);
    }

    if (!cleanUsername || !cleanSlug) {
      return apiError("Username and wishlist slug are required", 400);
    }

    let viewerUserId: string | null = null;
    if (request.headers.get("authorization")) {
      const authResult = await authenticateMobileRequest(request);
      if (authResult.user) viewerUserId = authResult.user.id;
    }

    const result = await getWishlistByUsernameAndSlugCore(
      cleanUsername,
      cleanSlug,
      viewerUserId,
    );

    if (!result.success) {
      return apiError(
        result.error || "Wishlist not found",
        result.status ?? 404,
      );
    }

    return apiSuccess(result.data);
  } catch (error) {
    console.error("Mobile API Get Wishlist Detail Error:", error);
    return apiError("Failed to load wishlist", 500);
  }
}
