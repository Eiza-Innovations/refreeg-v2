"use client";

import { useQuery } from "@tanstack/react-query";
import { getUserRoleInfo } from "@/actions/admin/role-actions";

export function useUserRole(userId: string | undefined) {
  return useQuery({
    queryKey: ["userRole", userId],
    queryFn: () => (userId ? getUserRoleInfo(userId) : null),
    enabled: !!userId,
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
}
