import { NextRequest } from "next/server";
import { apiError, apiSuccess, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { toggleCommentLike } from "@/actions/causes/comment-actions";
import { isUuid } from "@/lib/uuid";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!isUuid(id)) {
    return apiError("Invalid comment id", 400);
  }

  try {
    const result = await toggleCommentLike(id, user!.id);
    if (!result) {
      return apiError("Comment not found", 404);
    }
    return apiSuccess(result);
  } catch (error) {
    console.error("Mobile API Toggle Comment Like Error:", error);
    return apiError("Internal server error", 500);
  }
}
