"use client";

import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { BreetReportPager } from "@/components/payments/breet-report-pager";
import { organizerBreetColumns } from "@/components/payments/breet-report/columns";
import type { BreetOrganizerTableProps } from "@/types/breet-report-types";

export function BreetOrganizerTable({
  report,
  path,
}: BreetOrganizerTableProps) {
  const query = report.cause ? `&cause=${report.cause.id}` : "";
  if (report.count === 0)
    return (
      <EmptyState
        title="No crypto donations yet"
        description="They will show up here when someone gives in USDT."
      />
    );
  return (
    <section className="space-y-4 rounded-2xl border border-hairline bg-surface p-3 sm:p-6">
      <DataTable
        className="[&_td]:whitespace-nowrap"
        columns={organizerBreetColumns}
        data={report.rows}
        pageSize={report.pageSize}
      />
      <BreetReportPager
        {...report}
        href={(page) => `${path}?page=${page}${query}`}
      />
    </section>
  );
}
