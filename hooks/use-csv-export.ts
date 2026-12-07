"use client";

import { useMutation } from "@tanstack/react-query";
import { downloadCsv } from "@/lib/download-csv";
import type { CsvExportOptions } from "@/types/campaign-analytics-props-types";

/** Exports every matching row: loads them on demand, since tables hold one page. */
export function useCsvExport<T>({
  filename,
  headers,
  load,
  toRow,
}: CsvExportOptions<T>) {
  const mutation = useMutation({
    mutationFn: async () => {
      const result = await load();
      if (result.data) {
        downloadCsv(filename, headers, result.data.rows.map(toRow));
      }
      return result;
    },
  });
  return {
    exportCsv: () => {
      if (!mutation.isPending) mutation.mutate();
    },
    error: mutation.data?.error ?? mutation.error?.message,
  };
}
