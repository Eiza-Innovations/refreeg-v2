import { optionLabel } from "@/lib/options/option-label";
import {
  funnelSegmentOptions,
  funnelStepOptions,
} from "@/lib/options/campaign-analytics.options";
import type {
  FunnelSegmentRow,
  FunnelStep,
  SegmentCounts,
  SegmentRow,
} from "@/types/campaign-analytics-types";

const steps = funnelStepOptions.map((option) => option.value);

export const deviceFrom = (userAgent: string | null) => {
  if (!userAgent) return null;
  if (/android/i.test(userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";
  if (/mobile/i.test(userAgent)) return "mobile";
  return "desktop";
};

const DECLINE_PATTERN =
  /decline|insufficient|invalid|do_not honour|do_not_honor|blocked|expired|limit|pickup|stolen|lost|security|3ds|auth/i;

export const failureReason = (data: {
  status?: string;
  channel?: string;
  gateway_response?: string;
}) => {
  const gateway = data.gateway_response ?? "";
  if (/time(d)? ?out/i.test(gateway)) return "timeout";
  if (["bank_transfer", "bank", "ussd"].includes(data.channel ?? "")) {
    return "transfer_incomplete";
  }
  if (data.status === "abandoned") return "abandoned";
  if (DECLINE_PATTERN.test(gateway)) return "card_declined";
  return "unknown";
};

const SEGMENT_MIN_SAMPLE = 5;

const segmentMatchers: Record<
  (typeof funnelSegmentOptions)[number]["value"],
  (row: SegmentRow) => boolean
> = {
  android: (row) => row.device === "android",
  ios: (row) => row.device === "ios",
  big_gift: (row) => row.big_gift === true,
  first_time: (row) => row.first_time === true,
  no_photo: (row) => row.no_photo,
};

export const stepTotals = (rows: SegmentRow[]) =>
  Object.fromEntries(
    steps.map((step) => [
      step,
      rows.reduce((sum, row) => sum + Number(row[step]), 0),
    ]),
  ) as SegmentCounts;

export function worstSteps(rows: SegmentRow[]): FunnelSegmentRow[] {
  const all = stepTotals(rows);
  return funnelSegmentOptions.flatMap(({ label, value }) => {
    const seg = stepTotals(rows.filter(segmentMatchers[value]));
    const drops = steps.slice(1).flatMap((step, index) => {
      const before = steps[index];
      if (
        seg[before] < SEGMENT_MIN_SAMPLE ||
        all[before] < SEGMENT_MIN_SAMPLE
      ) {
        return [];
      }
      if (!all[step]) return [];
      const rate = seg[step] / seg[before];
      const base = all[step] / all[before];
      return [{ step, drop: (rate - base) / base }];
    });
    const worst = drops.sort((a, b) => a.drop - b.drop)[0];
    // A gap that would print as 0% is not worth listing.
    return worst && Math.round(worst.drop * 100) < 0
      ? [{ segment: label, step: worst.step, dropVsAverage: worst.drop * 100 }]
      : [];
  });
}

export const transitionLabel = (step: FunnelStep) => {
  const index = steps.indexOf(step);
  if (index <= 0) return optionLabel(funnelStepOptions, step).toLowerCase();
  const before = optionLabel(funnelStepOptions, steps[index - 1]);
  const after = optionLabel(funnelStepOptions, step);
  return `${before.toLowerCase()} → ${after.toLowerCase()}`;
};
