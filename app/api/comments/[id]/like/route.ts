import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { isUuid } from "@/lib/uuid";
import { toggleCommentLike } from "@/actions/causes/comment-actions";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Please sign in to heart comments" },
      { status: 401 },
    );
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json(
      { error: "Invalid comment id" },
      { status: 400 },
    );
  }

  try {
    const result = await toggleCommentLike(id, session.user.id);
    if (!result) {
      return NextResponse.json(
        { error: "Comment not found" },
        { status: 404 },
      );
    }
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Failed to toggle comment like:", error);
    return NextResponse.json(
      { error: "Failed to update heart" },
      { status: 500 },
    );
  }
}
