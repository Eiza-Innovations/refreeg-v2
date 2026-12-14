import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { listRepliesForComment } from "@/actions/causes/comment-actions";
import { COMMENT_USER_SELECT } from "@/lib/comments/comment-service";
import { mapUserToCommentUser } from "@/lib/comments/map-comment-user";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parentId = searchParams.get("parentId");
  const entityType = searchParams.get("entityType");

  if (!parentId) {
    return NextResponse.json(
      { error: "parentId required" },
      { status: 400 },
    );
  }

  try {
    if (entityType === "petition") {
      const replies = await prisma.petition_comments.findMany({
        where: { parent_id: parentId },
        orderBy: { created_at: "asc" },
        take: 100,
        include: {
          user: { select: COMMENT_USER_SELECT },
        },
      });

      const replyIds = replies.map((r) => r.id);
      const nestedCounts =
        replyIds.length > 0
          ? await prisma.petition_comments.groupBy({
              by: ["parent_id"],
              where: { parent_id: { in: replyIds } },
              _count: { id: true },
            })
          : [];

      const countsMap = new Map(
        nestedCounts.map((c) => [c.parent_id, c._count.id]),
      );

      const repliesWithCounts = replies.map((reply) => ({
        ...reply,
        created_at: reply.created_at.toISOString(),
        updated_at: reply.created_at.toISOString(),
        user: mapUserToCommentUser(reply.user),
        replies_count: countsMap.get(reply.id) ?? 0,
      }));

      return NextResponse.json(repliesWithCounts);
    }

    const session = await auth();
    const replies = await listRepliesForComment(parentId, session?.user?.id);
    return NextResponse.json(replies);
  } catch (error) {
    console.error("Failed to fetch replies:", error);
    return NextResponse.json(
      { error: "Failed to fetch replies" },
      { status: 500 },
    );
  }
}
