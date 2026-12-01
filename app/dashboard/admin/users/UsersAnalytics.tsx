"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Small, Span } from "@/components/marketing/Typography";
import { AnalyticsHeader } from "@/components/admin/campaign-analytics/AnalyticsHeader";
import { KpiCard } from "@/components/admin/campaign-analytics/KpiCard";
import { TrendBarChart } from "@/components/admin/campaign-analytics/TrendBarChart";
import { UserAnalyticsSkeleton } from "@/components/admin/users/UserAnalyticsSkeleton";
import { useAnalyticsPeriod } from "@/hooks/use-campaign-analytics";
import { useUserAnalytics } from "@/hooks/use-user-analytics";
import { downloadCsv } from "@/lib/download-csv";
import { goalPercent } from "@/lib/progress";
import { formatCount, percentChange } from "@/lib/campaign-analytics/format";

/** Header, KPIs and sign-up trend for the admin users page. */
export function UsersAnalytics() {
  const router = useRouter();
  const { period, compare } = useAnalyticsPeriod();
  const overview = useUserAnalytics(period);
  const data = overview.data;
  const changeOf = (current: number | null, previous: number | null) =>
    compare ? percentChange(current, previous) : undefined;

  const handleExport = () => {
    if (!data) return;
    downloadCsv(
      `user-analytics-${period}`,
      ["Metric", "This period", "Last period"],
      [
        ["Total users", data.totalUsers, data.usersAtPeriodStart],
        ["New users", data.newUsers.value, data.newUsers.previous],
        [
          "Active users (7 days)",
          data.activeUsers.value,
          data.activeUsers.previous,
        ],
        ["Blocked users", data.blockedUsers, ""],
        ...data.series.map((point) => [point.label, point.count, ""]),
      ],
    );
  };

  const header = (
    <AnalyticsHeader
      title="Users"
      description="Who signed up, who keeps coming back, and every account on RefreeG."
      onExport={data ? handleExport : undefined}
    />
  );

  if (overview.error) {
    return (
      <>
        {header}
        <EmptyState
          variant="page"
          className="py-16"
          icon={<AlertTriangle className="h-7 w-7 text-rust" />}
          title="User analytics are unavailable"
          description={overview.error}
          action={
            <Button variant="ink" size="sm" onClick={() => router.refresh()}>
              Try again
            </Button>
          }
        />
      </>
    );
  }

  if (!data) {
    return (
      <>
        {header}
        <UserAnalyticsSkeleton />
      </>
    );
  }

  const activeShare = goalPercent(data.activeUsers.value ?? 0, data.totalUsers);
  const blockedShare = goalPercent(data.blockedUsers, data.totalUsers);

  return (
    <>
      {header}

      <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total users"
          value={formatCount(data.totalUsers)}
          chip="all time"
          chipVariant="blue"
          change={changeOf(data.totalUsers, data.usersAtPeriodStart)}
        />
        <KpiCard
          label="Active users"
          value={formatCount(data.activeUsers.value ?? 0)}
          chip="last 7 days"
          chipVariant="forest"
          change={changeOf(data.activeUsers.value, data.activeUsers.previous)}
        />
        <KpiCard
          label="New users"
          value={formatCount(data.newUsers.value ?? 0)}
          chip={data.cohortLabel}
          chipVariant="held"
          change={changeOf(data.newUsers.value, data.newUsers.previous)}
        />
        <KpiCard
          label="Blocked users"
          value={formatCount(data.blockedUsers)}
          chip="blocked"
          chipVariant="critical"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card variant="surface" className="min-w-0">
          <CardHeader className="space-y-0.5 pb-2">
            <CardTitle className="text-base">Sign-ups over time</CardTitle>
            <Small className="block text-ink/50">
              {data.cohortLabel} · {data.newUsers.value ?? 0} new users
            </Small>
          </CardHeader>
          <CardContent>
            {data.newUsers.value === 0 ? (
              <EmptyState
                title="No sign-ups in this period"
                description="New accounts will appear here as people join."
              />
            ) : (
              <TrendBarChart
                series={data.series}
                measure="count"
                ariaLabel="New users over the reporting period"
                hint={(point) => `${point.count} sign-ups`}
              />
            )}
          </CardContent>
        </Card>

        <Card variant="surface" className="min-w-0">
          <CardHeader className="space-y-0.5 pb-2">
            <CardTitle className="text-base">Account health</CardTitle>
            <Small className="block text-ink/50">
              Share of all {formatCount(data.totalUsers)} accounts
            </Small>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <Span className="text-sm text-ink">
                  Active in the last 7 days
                </Span>
                <Small className="tabular-nums text-ink/60">
                  {activeShare}%
                </Small>
              </div>
              <Progress
                value={activeShare}
                indicatorVariant="forest"
                className="h-1.5"
                aria-label={`${activeShare}% of users active in the last 7 days`}
              />
              <Small className="block text-[11px] text-ink/40">
                Came back on a day after they signed up.
              </Small>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <Span className="text-sm text-ink">Blocked</Span>
                <Small className="tabular-nums text-ink/60">
                  {blockedShare}%
                </Small>
              </div>
              <Progress
                value={blockedShare}
                indicatorClassName="bg-rust"
                className="h-1.5"
                aria-label={`${blockedShare}% of users blocked`}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
