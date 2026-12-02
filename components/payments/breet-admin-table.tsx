"use client";

import { DataTable } from "@/components/ui/data-table";
import { BreetReportPager } from "@/components/payments/breet-report-pager";
import { adminBreetColumns } from "@/components/payments/breet-report/columns";
import type { BreetAdminTableProps } from "@/types/breet-report-types";

export function BreetAdminTable({ report, path }: BreetAdminTableProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-hairline bg-surface p-3 sm:p-6">
      <DataTable
        className="[&_td]:whitespace-nowrap"
        columns={adminBreetColumns}
        data={report.rows}
        pageSize={report.pageSize}
      />
      <BreetReportPager {...report} href={(page) => `${path}?page=${page}`} />
    </section>
  );
}
