import { NextRequest } from "next/server";
import { apiError, apiSuccess, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { listUserWishlistsCore } from "@/lib/wishlist/wishlist-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const data = await listUserWishlistsCore(user!.id);
    return apiSuccess(data);
  } catch (error) {
    console.error("Mobile API My Wishlists Error:", error);
    return apiError("Failed to load your wishlists", 500);
  }
}
