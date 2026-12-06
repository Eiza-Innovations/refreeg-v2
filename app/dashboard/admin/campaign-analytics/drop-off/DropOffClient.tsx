"use client";

import { DropOffBody } from "./DropOffBody";
import { transitionLabel } from "@/lib/campaign-analytics/funnel";

import { AnalyticsHeader } from "@/components/admin/campaign-analytics/AnalyticsHeader";

import {
  useAnalyticsPeriod,
  useCampaignDropOff,
} from "@/hooks/use-campaign-analytics";
import { downloadCsv } from "@/lib/download-csv";

import {
  funnelStepOptions,
  leaveReasonOptions,
} from "@/lib/options/campaign-analytics.options";
import { optionLabel } from "@/lib/options/option-label";

export function DropOffClient() {
  const { period, compare } = useAnalyticsPeriod();
  const dropOff = useCampaignDropOff(period);
  const report = dropOff.data;
  const steps = report?.steps ?? [];
  const views = steps[0]?.sessions ?? 0;
  const handleExport = () =>
    downloadCsv(
      `drop-off-${period}`,
      ["Section", "Item", "This period", "Last period"],
      [
        ...steps.map((row) => [
          "Funnel",
          optionLabel(funnelStepOptions, row.step),
          row.sessions,
          row.previous,
        ]),
        ...(report?.reasons ?? []).map((row) => [
          "Left at payment",
          optionLabel(leaveReasonOptions, row.reason),
          row.sessions,
          null,
        ]),
        ...(report?.segments ?? []).map((row) => [
          "Where it's worst",
          `${row.segment} at ${transitionLabel(row.step)}`,
          `${Math.round(row.dropVsAverage)}%`,
          null,
        ]),
      ],
    );

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        crumb="Drop-off"
        title="Drop-off points"
        description="From opening a campaign to a completed gift on the web. Crypto and pledge gifts are tracked separately."
        onExport={
          views && !dropOff.isPlaceholderData ? handleExport : undefined
        }
      />

      <DropOffBody
        report={report}
        error={dropOff.visibleError}
        compare={compare}
        onRetry={() => {
          void dropOff.refetch();
        }}
      />
    </div>
  );
}
