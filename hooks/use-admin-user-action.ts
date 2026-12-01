"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { setUserRole } from "@/actions/admin/role-actions";
import {
  blockUser,
  deleteUserAsAdmin,
  unblockUser,
} from "@/actions/users/user-actions";
import type { UserActionType } from "@/types/role-types";

const runAction = {
  appoint_manager: (userId: string) => setUserRole(userId, "manager"),
  remove_manager: (userId: string) => setUserRole(userId, "user"),
  block: blockUser,
  unblock: unblockUser,
  delete: deleteUserAsAdmin,
} as const;

/** Runs one admin action on a user and refreshes the table when it succeeds. */
export function useAdminUserAction() {
  const router = useRouter();
  return useMutation({
    mutationFn: ({
      action,
      userId,
    }: {
      action: UserActionType;
      userId: string;
    }) => runAction[action](userId),
    onSuccess: (result) => {
      if (result.success) router.refresh();
    },
  });
}
