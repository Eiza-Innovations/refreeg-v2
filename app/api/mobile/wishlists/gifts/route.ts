import { NextRequest } from "next/server";
import { apiError, apiSuccess, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { listUserWishlistGiftsCore } from "@/lib/wishlist/wishlist-core";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const gifts = await listUserWishlistGiftsCore(user!.id);
    return apiSuccess({ gifts });
  } catch (error) {
    console.error("Mobile API Wishlist Gifts Error:", error);
    return apiError("Failed to load wishlist gifts", 500);
  }
}
