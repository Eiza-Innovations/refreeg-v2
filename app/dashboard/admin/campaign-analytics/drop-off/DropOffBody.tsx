"use client";
import { Lightbulb, MousePointerClick } from "lucide-react";

import { CalloutBanner } from "@/components/ui/callout-banner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { P, Small, Span } from "@/components/marketing/Typography";

import { FunnelBars } from "@/components/admin/campaign-analytics/FunnelBars";
import { LeaveReasonsList } from "@/components/admin/campaign-analytics/LeaveReasonsList";

import { signedPercent } from "@/lib/campaign-analytics/format";

import type { FunnelStep } from "@/types/campaign-analytics-types";
import { AnalyticsRetryError } from "@/components/admin/campaign-analytics/AnalyticsRetryError";
import { DropOffSkeleton } from "@/components/admin/campaign-analytics/DropOffSkeleton";
import { transitionLabel } from "@/lib/campaign-analytics/funnel";
import type { DropOffBodyProps } from "@/types/campaign-analytics-types";

export function DropOffBody({
  report,
  error,
  compare,
  onRetry,
}: DropOffBodyProps) {
  if (error)
    return (
      <AnalyticsRetryError
        className="py-16"
        title="Drop-off data is unavailable"
        error={error}
        onRetry={onRetry}
      />
    );
  if (!report) return <DropOffSkeleton />;
  const steps = report.steps;
  const views = steps[0]?.sessions ?? 0;
  if (views === 0)
    return (
      <EmptyState
        icon={<MousePointerClick className="h-6 w-6 text-ink/50" />}
        title="No giving activity tracked for this period"
        description="Steps are recorded as people open campaigns and give. Try a longer period."
      />
    );
  const paid = steps.at(-1)?.sessions ?? 0;

  const leak = steps
    .slice(1)
    .reduce<{ step: FunnelStep; lost: number } | null>((worst, row, index) => {
      const before = steps[index].sessions;
      if (!before) return worst;
      const lost = 1 - row.sessions / before;
      return !worst || lost > worst.lost ? { step: row.step, lost } : worst;
    }, null);

  return (
    <>
      <Card variant="surface">
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base">Giving funnel</CardTitle>
          {views > 0 && (
            <Small className="text-ink/50">
              {((paid / views) * 100).toFixed(1)}% of views end in a gift
            </Small>
          )}
        </CardHeader>
        <CardContent>
          <FunnelBars steps={steps} compare={compare} size="full" />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card variant="surface">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Why people leave at payment
            </CardTitle>
          </CardHeader>
          <CardContent>
            <LeaveReasonsList reasons={report.reasons} />
          </CardContent>
        </Card>

        <Card variant="surface">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Where it&rsquo;s worst</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {report.segments.length === 0 ? (
              <P className="text-ink/60 md:text-sm">
                No group converts worse than average in this period.
              </P>
            ) : (
              <ul className="divide-y divide-hairline text-sm">
                {report.segments.map((row) => (
                  <li
                    key={row.segment}
                    className="flex flex-wrap justify-between gap-2 py-2"
                  >
                    <Span className="text-ink/70">{row.segment}</Span>
                    <Span className="text-right font-medium text-rust">
                      {signedPercent(row.dropVsAverage)} ·{" "}
                      {transitionLabel(row.step)}
                    </Span>
                  </li>
                ))}
              </ul>
            )}
            {leak && (
              <CalloutBanner
                variant="blue"
                icon={<Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />}
                title={`Biggest leak: ${transitionLabel(leak.step)}`}
                description={`${Math.round(leak.lost * 100)}% of people who reach the previous step don't continue.`}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
