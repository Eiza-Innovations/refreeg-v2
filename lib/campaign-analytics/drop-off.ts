import { unstable_cache } from "next/cache";
import { stepTotals, worstSteps } from "@/lib/campaign-analytics/funnel";
import { funnelVisitGroups } from "@/lib/campaign-analytics/funnel-query";
import { reportingWindow } from "@/lib/campaign-analytics/period";
import { CAMPAIGN_ANALYTICS_TAG } from "@/lib/campaign-analytics/shared";
import { funnelStepOptions } from "@/lib/options/campaign-analytics.options";
import type {
  AnalyticsPeriod,
  DropOffReport,
  FunnelVisitGroup,
  SegmentCounts,
  SegmentRow,
} from "@/types/campaign-analytics-types";

const funnelSteps = funnelStepOptions.map((option) => option.value);

const toSegmentRow = ({
  depth,
  visits,
  device,
  big_gift,
  first_time,
  no_photo,
}: FunnelVisitGroup): SegmentRow => ({
  device,
  big_gift,
  first_time,
  no_photo,
  ...(Object.fromEntries(
    funnelSteps.map((step, index) => [step, depth > index ? visits : 0]),
  ) as SegmentCounts),
});

async function loadDropOff(period: AnalyticsPeriod): Promise<DropOffReport> {
  const w = reportingWindow(period);
  const [groups, previousGroups] = await Promise.all([
    funnelVisitGroups(w.from, w.to),
    funnelVisitGroups(w.previousFrom, w.previousTo),
  ]);

  const rows = groups.map(toSegmentRow);
  const current = stepTotals(rows);
  const previous = stepTotals(previousGroups.map(toSegmentRow));

  const reasons = new Map<string, number>();
  for (const { reason, visits } of groups) {
    if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + visits);
  }

  return {
    steps: funnelSteps.map((step) => ({
      step,
      sessions: current[step],
      previous: previous[step],
    })),
    reasons: [...reasons.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([reason, sessions]) => ({ reason, sessions })),
    segments: worstSteps(rows),
  };
}

export const getDropOffData = unstable_cache(
  loadDropOff,
  ["campaign-analytics-drop-off"],
  { revalidate: 300, tags: [CAMPAIGN_ANALYTICS_TAG] },
);
