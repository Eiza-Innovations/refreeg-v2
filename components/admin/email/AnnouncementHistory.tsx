"use client";

import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldError } from "@/components/ui/field-error";
import { CancelAnnouncementDialog } from "@/components/admin/email/cancel-announcement-dialog";
import { announcementColumns } from "@/components/admin/email/history-columns";
import { useAnnouncements } from "@/hooks/use-email-admin";
import type {
  AnnouncementHistoryProps,
  AnnouncementItem,
} from "@/types/email-types";

const PAGE_SIZE = 10;

export function AnnouncementHistory({ onEdit }: AnnouncementHistoryProps) {
  const { announcements, error, isLoading } = useAnnouncements();
  const [pageIndex, setPageIndex] = useState(0);
  const [cancelling, setCancelling] = useState<AnnouncementItem | null>(null);
  const columns = useMemo(
    () => announcementColumns({ onEdit, onCancel: setCancelling }),
    [onEdit],
  );

  if (error) return <FieldError message={error} />;
  if (!isLoading && announcements.length === 0) {
    return (
      <EmptyState
        title="No announcements yet"
        description="Announcements you send or schedule will appear here."
      />
    );
  }

  return (
    <Card variant="surface">
      <CardContent className="p-2">
        <DataTable
          columns={columns}
          data={announcements}
          pageSize={PAGE_SIZE}
          pageIndex={pageIndex}
          onPageIndexChange={setPageIndex}
          pagination
        />
      </CardContent>
      <CancelAnnouncementDialog
        announcement={cancelling}
        onClose={() => setCancelling(null)}
      />
    </Card>
  );
}
