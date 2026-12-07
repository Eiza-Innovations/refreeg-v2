"use client";

import type { AnalyticsHeaderProps } from "@/types/campaign-analytics-props-types";

import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Heading, P, Span } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import { useAnalyticsPeriod } from "@/hooks/use-campaign-analytics";
import { analyticsPeriodOptions } from "@/lib/options/campaign-analytics.options";
import type { AnalyticsPeriod } from "@/types/campaign-analytics-types";

const CAMPAIGN_LANDING_HREF = "/dashboard/admin/campaign-analytics";

export function AnalyticsHeader({
  crumb,
  title,
  description,
  onExport,
  showPeriod = true,
  action,
  landingHref = CAMPAIGN_LANDING_HREF,
  crumbRootLabel = "Campaign analytics",
}: AnalyticsHeaderProps) {
  const { period, setPeriod, compare, setCompare } = useAnalyticsPeriod();

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0 space-y-1">
        {crumb && (
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-ink/50"
          >
            <Link href={landingHref} className="hover:text-ink">
              {crumbRootLabel}
            </Link>
            <ArrowRight className="h-3 w-3" />
            <Span>{crumb}</Span>
          </nav>
        )}
        <Heading
          as="h1"
          size="subsection"
          className="tracking-tight md:text-3xl"
        >
          {title}
        </Heading>
        <P className="text-ink/60 md:text-sm">{description}</P>
      </div>
      <div className="flex flex-wrap items-center gap-3 lg:shrink-0 lg:justify-end">
        {showPeriod && (
          <>
            <Tabs
              value={period}
              onValueChange={(value) => setPeriod(value as AnalyticsPeriod)}
            >
              <TabsList variant="pill" aria-label="Reporting period">
                {analyticsPeriodOptions.map((option) => (
                  <TabsTrigger
                    key={option.value}
                    value={option.value}
                    variant="pill"
                  >
                    {option.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Button
              variant="surface"
              className={cn(compare && "border-ink bg-bone")}
              aria-pressed={compare}
              onClick={() => setCompare(!compare)}
            >
              Compare to last period
            </Button>
          </>
        )}
        {action}
        {onExport && (
          <Button variant="ink" onClick={onExport}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        )}
      </div>
    </div>
  );
}
