"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Gauge, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { AnalyticsHeader } from "@/components/admin/campaign-analytics/AnalyticsHeader";
import { SkeletonTableBody } from "@/components/admin/campaign-analytics/SkeletonTableBody";
import { VelocityFilters } from "@/components/admin/campaign-analytics/VelocityFilters";
import { FieldError } from "@/components/ui/field-error";
import { getFundingVelocity } from "@/actions/admin/campaign-analytics-actions";
import { useCsvExport } from "@/hooks/use-csv-export";
import { useDebounce } from "@/hooks/use-debounce";
import { VELOCITY_PAGE_SIZE } from "@/lib/campaign-analytics/paging";
import type { VelocityFilterState } from "@/types/campaign-analytics-props-types";
import {
  useAnalyticsPeriod,
  useFundingVelocity,
} from "@/hooks/use-campaign-analytics";
import { velocityColumns } from "./columns";

const emptyFilters: VelocityFilterState = {
  search: "",
  category: "all",
  forecast: "all",
  state: "live",
};

export function FundingVelocityClient() {
  const { period, compare } = useAnalyticsPeriod();
  const [filters, setFilters] = useState(emptyFilters);
  const [pageIndex, setPageIndex] = useState(0);
  const search = useDebounce(filters.search);
  const velocity = useFundingVelocity(period, {
    ...filters,
    search,
    page: pageIndex,
  });
  const columns = useMemo(() => velocityColumns(compare), [compare]);
  const rows = velocity.data?.rows ?? [];

  const setFilter = (key: keyof VelocityFilterState, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPageIndex(0);
  };

  const { exportCsv, error: exportError } = useCsvExport({
    filename: `funding-velocity-${period}`,
    headers: [
      "Campaign",
      "Creator",
      "Category",
      "Raised",
      "Goal",
      "Naira per day",
      "Days left",
      "Forecast",
    ],
    load: () => getFundingVelocity(period, { ...filters, search, page: null }),
    toRow: (row) => [
      row.title,
      row.owner,
      row.category,
      Math.round(row.raised),
      Math.round(row.goal),
      Math.round(row.perDay),
      row.daysLeft,
      row.forecast,
    ],
  });

  const filtersActive =
    filters.search.trim() !== "" ||
    filters.category !== "all" ||
    filters.forecast !== "all";

  const emptyState = velocity.error
    ? {
        icon: <AlertTriangle className="h-7 w-7 text-rust" />,
        title: "Velocity is unavailable",
        description: velocity.error,
      }
    : filtersActive
      ? {
          icon: <Search className="h-7 w-7" />,
          title: "No matches for these filters",
          description: "Clear them to see every campaign in this state.",
          action: (
            <Button
              variant="ink"
              size="sm"
              onClick={() =>
                setFilters({ ...emptyFilters, state: filters.state })
              }
            >
              Clear filters
            </Button>
          ),
        }
      : {
          icon: <Gauge className="h-7 w-7" />,
          title: `No ${filters.state} campaigns`,
          description:
            "Approved campaigns show up here with how fast they're raising.",
        };

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        crumb="Velocity"
        title="Funding velocity"
        description="Approved campaigns ranked by funding velocity this period. Ended campaigns appear for the last 90 days."
        onExport={
          rows.length && !velocity.isPlaceholderData ? exportCsv : undefined
        }
      />

      <VelocityFilters
        filters={filters}
        categories={velocity.data?.categories ?? []}
        onChange={setFilter}
      />
      <FieldError message={exportError} />

      <Card variant="surface" className="overflow-hidden py-0">
        <CardContent className="p-0">
          {velocity.isLoading && !velocity.data ? (
            <SkeletonTableBody columns={6} rows={8} />
          ) : rows.length === 0 ? (
            <EmptyState variant="page" className="py-16" {...emptyState} />
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              total={velocity.data?.total ?? 0}
              pageSize={VELOCITY_PAGE_SIZE}
              pageIndex={velocity.data?.page ?? 0}
              onPageIndexChange={setPageIndex}
              pagination
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
