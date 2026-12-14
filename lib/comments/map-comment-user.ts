import type { CommentUser, CommentUserRow } from "@/types/comment-types";

export function mapUserToCommentUser(
  user: CommentUserRow | null | undefined,
  authorName?: string | null,
): CommentUser {
  if (!user) {
    return {
      full_name: authorName?.trim() || "Anonymous",
      profile_photo: null,
      username: null,
    };
  }

  return {
    ...(user.id ? { id: user.id } : {}),
    full_name: user.fullName || authorName?.trim() || "Anonymous",
    profile_photo: user.profilePhoto,
    username: user.username,
  };
}
