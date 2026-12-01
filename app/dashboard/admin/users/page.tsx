import type React from "react";
import Link from "next/link";
import { Shield } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { WorkspaceFrame } from "@/components/admin/workspace/workspace-frame";
import { UserSearch } from "@/components/engagement/Search";
import { auth } from "@/lib/auth/auth";
import {
  listUsersWithRolesPage,
  getPendingKycSummary,
} from "@/actions/admin/role-actions";
import type {
  AdminUsersSearchParams,
  UsersWithRolesPage,
} from "@/types/role-types";
import { ExportCSVButton } from "./components/export-csv-button";
import { SendKycReminderButton } from "./components/send-kyc-reminder-button";
import { UserFilters } from "@/components/admin/users/UserFilters";
import { adminUserFiltersSchema } from "@/lib/schemas/admin-user-filters.schema";
import { UsersTable } from "./users-table";
import { UsersAnalytics } from "./UsersAnalytics";

const USERS_PAGE_SIZE = 10;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<AdminUsersSearchParams>;
}) {
  const params = await searchParams;
  const filters = adminUserFiltersSchema.parse(params);
  const session = await auth();
  const currentUserRole =
    (session?.user as { role?: string } | undefined)?.role ?? "admin";

  const requestedPage = Math.max(Number.parseInt(params.page || "1") || 1, 1);
  let usersPage: UsersWithRolesPage;
  let pendingKyc: { count: number; firstUserId: string | null };

  try {
    [usersPage, pendingKyc] = await Promise.all([
      listUsersWithRolesPage({
        page: requestedPage,
        pageSize: USERS_PAGE_SIZE,
        search: params.search,
        filters,
      }),
      getPendingKycSummary(params.search),
    ]);
  } catch (err) {
    console.error("AdminUsersPage data fetch error:", err);
    return (
      <WorkspaceFrame className="mx-auto max-w-xl py-12">
        <EmptyState
          variant="page"
          icon={<Shield className="h-8 w-8 text-rust" />}
          title="Unable to load users"
          description="Couldn't load users. Check the server logs for details."
        />
      </WorkspaceFrame>
    );
  }

  const users = usersPage.users;
  const kycAttentionCount = pendingKyc.count;

  return (
    <WorkspaceFrame className="mx-auto max-w-[1440px] space-y-4 sm:space-y-6">
      <UsersAnalytics />

      {kycAttentionCount > 0 && pendingKyc.firstUserId && (
        <CalloutBanner
          variant="gold"
          icon={<Shield className="mt-0.5 h-5 w-5 text-amber" />}
          title={`${kycAttentionCount} KYC submission${kycAttentionCount > 1 ? "s" : ""} require review`}
          description={`There ${kycAttentionCount === 1 ? "is" : "are"} ${kycAttentionCount} user${kycAttentionCount > 1 ? "s" : ""} with new or edited KYC submissions awaiting your attention.`}
          action={
            <Button variant="ink" size="sm" asChild>
              <Link
                href={`/dashboard/admin/users/kyc/${pendingKyc.firstUserId}`}
              >
                Review Now
              </Link>
            </Button>
          }
        />
      )}

      <Card variant="surface" className="min-w-0 overflow-hidden py-0">
        <CardHeader className="flex-col gap-3 space-y-0 border-b border-hairline px-4 py-3 sm:px-6 md:flex-row md:items-center md:justify-between">
          <CardTitle className="text-base">All users</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <SendKycReminderButton />
            <ExportCSVButton />
            <UserFilters filters={filters} />
            <UserSearch defaultValue={params.search} />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <UsersTable
            users={users}
            currentUserRole={currentUserRole}
            page={usersPage.page}
            pageSize={usersPage.pageSize}
            total={usersPage.total}
            totalPages={usersPage.totalPages}
          />
        </CardContent>
      </Card>
    </WorkspaceFrame>
  );
}
