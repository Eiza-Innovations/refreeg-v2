"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useExportUsersCsv } from "@/hooks/use-admin-user-tools";

export function ExportCSVButton() {
  const exportCsv = useExportUsersCsv();

  return (
    <Button
      onClick={() => exportCsv.mutate()}
      disabled={exportCsv.isPending}
      variant="subtle"
      size="sm"
      className="gap-2"
    >
      <Download className="h-4 w-4" />
      {exportCsv.isPending ? "Exporting..." : "Export CSV"}
    </Button>
  );
}
