"use client";

import Link from "next/link";
import type { BreetReportTableProps } from "@/types/breet-report-types";
import { P } from "@/components/marketing/Typography";
import { DataTable } from "@/components/ui/data-table";
import {
  adminBreetColumns,
  organizerBreetColumns,
} from "./breet-report/columns";

export function BreetReportTable({
  report,
  path,
  admin = false,
}: BreetReportTableProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-hairline bg-surface p-4 sm:p-6">
      <P className="text-sm text-ink/70">
        {report.count} recorded deposits.{" "}
        {admin
          ? `Environment: ${report.environment}. Gross conversion includes any charges paid by the giver.`
          : "Bank payments are shown when confirmed by our payment provider."}
      </P>
      <DataTable
        columns={admin ? adminBreetColumns : organizerBreetColumns}
        data={report.rows}
        pageSize={report.pageSize}
      />
      <nav
        aria-label="Report pages"
        className="flex gap-4 text-sm text-blue-accent"
      >
        {report.page > 1 && (
          <Link href={`${path}?page=${report.page - 1}`}>Previous</Link>
        )}
        {report.page * report.pageSize < report.count && (
          <Link href={`${path}?page=${report.page + 1}`}>Next</Link>
        )}
      </nav>
    </section>
  );
}
