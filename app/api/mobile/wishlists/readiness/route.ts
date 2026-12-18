import { NextRequest } from "next/server";
import { apiError, apiSuccess, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { getWishlistReadinessCore } from "@/lib/wishlist/wishlist-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const readiness = await getWishlistReadinessCore(user!.id);
    return apiSuccess(readiness);
  } catch (error) {
    console.error("Mobile API Wishlist Readiness Error:", error);
    return apiError("Failed to check wishlist readiness", 500);
  }
}
