export type CommentEntityType = "cause" | "petition";

export interface CommentUser {
  id?: string;
  full_name: string | null;
  profile_photo: string | null;
  username?: string | null;
}

export interface CommentUserRow {
  id?: string;
  fullName: string | null;
  profilePhoto: string | null;
  username: string | null;
}

export interface Comment {
  id: string;
  cause_id: string;
  user_id: string | null;
  author_name?: string | null;
  donation_id?: string | null;
  is_donor?: boolean;
  is_creator?: boolean;
  likes_count?: number;
  liked_by_me?: boolean;
  content: string;
  created_at: string;
  updated_at: string;
  is_edited: boolean;
  parent_id: string | null;
  user: CommentUser;
  replies?: Comment[];
  replies_count?: number;
}

export interface CreateDonationCommentInput {
  donationId: string;
  causeId: string;
  userId?: string | null;
  donorName?: string | null;
  message?: string | null;
  isAnonymous?: boolean;
  createdAt?: Date;
}

export interface ToggleCommentLikeResult {
  liked: boolean;
  likes_count: number;
}

export interface CommentsSectionProps {
  comments: Comment[];
  causeId: string;
  currentUserId?: string;
  causeOwnerId?: string;
  onCommentAdded?: (newComment: Comment) => void;
  onCommentDeleted?: (commentId: string) => void;
  entityType?: CommentEntityType;
}

export interface CommentItemProps {
  comment: Comment;
  causeId: string;
  currentUserId?: string;
  causeOwnerId?: string;
  onCommentDeleted: (commentId: string) => void;
  onCommentUpdated?: (updatedComment: Comment) => void;
  onReplyClick?: (authorName: string) => void;
  entityType?: CommentEntityType;
  isReply?: boolean;
}

export interface CommentFormProps {
  causeId: string;
  onCommentAdded: (comment: Comment) => void;
  entityType?: CommentEntityType;
}

export interface ReplyFormProps {
  causeId: string;
  parentId: string;
  onReplyAdded: (reply: Comment) => void;
  onCancel?: () => void;
  initialMention?: string;
  entityType?: CommentEntityType;
  autoOpen?: boolean;
}

export interface EditCommentFormProps {
  initialContent: string;
  onSave: (content: string) => Promise<void>;
  onCancel: () => void;
  isPending?: boolean;
  errorMessage?: string | null;
}

export interface DeleteCommentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isPending: boolean;
  errorMessage?: string | null;
}

export interface CreateCommentPayload {
  causeId: string;
  content: string;
  parentId?: string;
  entityType?: CommentEntityType;
}

export interface UpdateCommentPayload {
  commentId: string;
  content: string;
  entityType?: CommentEntityType;
}

export interface DeleteCommentPayload {
  commentId: string;
  entityType?: CommentEntityType;
}

export interface ToggleCommentLikePayload {
  commentId: string;
}

export interface CommentRowWithUser {
  id: string;
  cause_id: string;
  user_id: string | null;
  author_name?: string | null;
  donation_id?: string | null;
  content: string;
  parent_id: string | null;
  created_at: Date;
  updated_at: Date;
  is_edited: boolean | null;
  user: CommentUserRow | null;
}

export interface EnrichCommentsOptions {
  causeId: string;
  causeOwnerId?: string | null;
  currentUserId?: string | null;
  replyCountMap?: Map<string | null, number>;
}

export interface CommentAvatarProps {
  name: string;
  photo: string | null;
  href: string | null;
  size?: "md" | "sm";
}

export interface CommentActionsBarProps {
  isCause: boolean;
  isReply: boolean;
  isOwner: boolean;
  isEditing: boolean;
  canReply: boolean;
  isSignedIn: boolean;
  likedByMe: boolean;
  likesCount: number;
  likePending: boolean;
  repliesCount: number;
  showReplies: boolean;
  onToggleLike: () => void;
  onReply: () => void;
  onToggleReplies: () => void;
  onEdit: () => void;
  onDelete: () => void;
}



