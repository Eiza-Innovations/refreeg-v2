import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import {
  createComment,
  listCommentsForCause,
} from "@/actions/causes/comment-actions";
import { mapUserToCommentUser } from "@/lib/comments/map-comment-user";
import { COMMENT_USER_SELECT } from "@/lib/comments/comment-service";
import { commentSchema } from "@/lib/schemas/comment.schema";
import { isUuid } from "@/lib/uuid";

export async function POST(request: NextRequest) {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Please sign in to post a comment" },
      { status: 401 },
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400 },
    );
  }

  const causeId = typeof body.causeId === "string" ? body.causeId.trim() : "";
  const parentId =
    typeof body.parentId === "string" && body.parentId.trim()
      ? body.parentId.trim()
      : undefined;
  const entityType = body.entityType === "petition" ? "petition" : "cause";

  if (!causeId || !isUuid(causeId)) {
    return NextResponse.json(
      { error: "Valid campaign ID is required" },
      { status: 400 },
    );
  }

  if (parentId && !isUuid(parentId)) {
    return NextResponse.json(
      { error: "Invalid parent comment ID" },
      { status: 400 },
    );
  }

  const parsedContent = commentSchema.safeParse({ content: body.content });
  if (!parsedContent.success) {
    return NextResponse.json(
      { error: parsedContent.error.issues[0]?.message || "Invalid comment" },
      { status: 400 },
    );
  }

  try {
    const userId = session.user.id;
    const cleanContent = parsedContent.data.content;

    if (entityType === "petition") {
      const comment = await prisma.petition_comments.create({
        data: {
          petition_id: causeId,
          user_id: userId,
          content: cleanContent,
          parent_id: parentId || null,
          is_edited: false,
        },
      });
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: COMMENT_USER_SELECT,
      });
      return NextResponse.json(
        {
          ...comment,
          created_at: comment.created_at.toISOString(),
          updated_at: comment.created_at.toISOString(),
          user: mapUserToCommentUser(user),
          replies_count: 0,
        },
        { status: 201 },
      );
    }

    const created = await createComment(
      causeId,
      userId,
      cleanContent,
      parentId,
    );
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("Failed to create comment:", error);
    return NextResponse.json(
      { error: "Failed to create comment" },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const causeId = searchParams.get("causeId");
  const entityType = searchParams.get("entityType");

  if (!causeId) {
    return NextResponse.json({ error: "causeId required" }, { status: 400 });
  }

  try {
    if (entityType === "petition") {
      const comments = await prisma.petition_comments.findMany({
        where: { petition_id: causeId, parent_id: null },
        orderBy: { created_at: "desc" },
        take: 100,
      });
      const userIds = Array.from(new Set(comments.map((c) => c.user_id)));
      const users =
        userIds.length > 0
          ? await prisma.user.findMany({
              where: { id: { in: userIds } },
              select: COMMENT_USER_SELECT,
            })
          : [];
      const userMap = new Map(users.map((u) => [u.id, u]));
      const result = comments.map((c) => ({
        ...c,
        created_at: c.created_at.toISOString(),
        updated_at: c.created_at.toISOString(),
        user: mapUserToCommentUser(userMap.get(c.user_id)),
      }));
      return NextResponse.json(result);
    }

    const session = await auth();
    const comments = await listCommentsForCause(causeId, session?.user?.id);
    return NextResponse.json(comments);
  } catch (error) {
    console.error("Failed to fetch comments:", error);
    return NextResponse.json(
      { error: "Failed to fetch comments" },
      { status: 500 },
    );
  }
}
