"use client";

import { useMemo } from "react";
import { DataTable } from "@/components/ui/data-table";
import { PaginationButton } from "@/components/engagement/PaginationButton";
import { Small } from "@/components/marketing/Typography";
import { createUsersColumns } from "./columns";
import type { UsersTableProps } from "@/types/role-types";

export function UsersTable({
  users,
  currentUserRole,
  page,
  pageSize,
  total,
  totalPages,
}: UsersTableProps) {
  const columns = useMemo(
    () => createUsersColumns(currentUserRole),
    [currentUserRole],
  );

  return (
    <div>
      <DataTable columns={columns} data={users} />
      <div className="flex flex-col items-center justify-between gap-3 border-t border-hairline px-4 py-3 sm:flex-row sm:px-6">
        <Small className="text-xs text-ink/50">
          {total === 0
            ? "0 users"
            : `Showing ${(page - 1) * pageSize + 1}–${
                (page - 1) * pageSize + users.length
              } of ${total} users`}
        </Small>
        {totalPages > 1 && (
          <PaginationButton currentPage={page} totalPages={totalPages} />
        )}
      </div>
    </div>
  );
}
