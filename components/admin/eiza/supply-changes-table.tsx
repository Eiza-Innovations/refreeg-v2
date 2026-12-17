"use client";

import { Panel } from "@/components/admin/workspace/panel";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import {
  approvedByLabel,
  signedAmount,
  supplyChangeColumns,
  supplyStatusLabel,
} from "@/components/admin/eiza/supply-change-columns";
import { downloadCsv } from "@/lib/download-csv";
import { formatDate } from "@/lib/format-date";
import type { EizaSupplyChange } from "@/types/eiza-supply-types";

export function SupplyChangesTable({
  changes,
}: {
  changes: EizaSupplyChange[];
}) {
  const exportCsv = () =>
    downloadCsv(
      "eiza-supply-changes",
      [
        "Date",
        "Action",
        "Amount",
        "Reason",
        "Requested by",
        "Approved by",
        "Status",
      ],
      changes.map((change) => [
        formatDate(change.createdAt),
        change.action,
        signedAmount(change),
        change.reason,
        change.requestedBy,
        approvedByLabel(change),
        supplyStatusLabel(change.status),
      ]),
    );

  return (
    <Panel
      title="Supply changes"
      aside={
        changes.length > 0 && (
          <Button
            variant="bare"
            size="bare"
            onClick={exportCsv}
            className="text-xs font-semibold text-blue-accent"
          >
            Export
          </Button>
        )
      }
    >
      {changes.length === 0 ? (
        <EmptyState
          title="No supply changes yet"
          description="Mints and burns show here once they're requested."
        />
      ) : (
        <DataTable columns={supplyChangeColumns} data={changes} pageSize={20} />
      )}
    </Panel>
  );
}
