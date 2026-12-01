export type UserRole = "admin" | "manager" | "user";

export interface Role {
  id: string;
  user_id: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface UserWithRole {
  id: string;
  email: string;
  role: UserRole;
  is_blocked: boolean;
  full_name?: string | null;
  username?: string | null;
  created_at: string;
  kyc_status?: "pending" | "approved" | "rejected" | null;
  kyc_verification_id?: string | null;
}

export interface UsersWithRolesPage {
  users: UserWithRole[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Result of an admin write; error is the message to show when it fails. */
export interface AdminActionResult {
  success: boolean;
  error: string | null;
}

/** URL params on /dashboard/admin/users. */
export type AdminUsersSearchParams = {
  search?: string;
  page?: string;
  status?: string;
  role?: string;
  joined?: string;
  kyc?: string;
};

export interface UsersTableProps {
  users: UserWithRole[];
  currentUserRole: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export type UserActionType =
  "appoint_manager" | "remove_manager" | "block" | "unblock" | "delete";

export interface UserActionsProps {
  user: UserWithRole;
  currentUserRole: string;
}

export interface ConfirmUserActionDialogProps {
  user: UserWithRole;
  action: UserActionType | null;
  onOpenChange: (open: boolean) => void;
}

export interface UserSearchProps {
  defaultValue?: string;
}

export interface PaginationButtonProps {
  currentPage: number;
  totalPages: number;
}

export interface CopyEmailProps {
  email: string;
}
