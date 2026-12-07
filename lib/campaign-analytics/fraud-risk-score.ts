import { DAY_MS } from "@/lib/campaign-analytics/period";
import { ownerName } from "@/lib/campaign-analytics/shared";
import { riskSignals } from "@/lib/campaign-analytics/fraud-risk-signals";
import type { loadRiskInputs } from "@/lib/campaign-analytics/fraud-risk-data";
import type { findTwins } from "@/lib/campaign-analytics/fraud-risk-twins";
import {
  RISK_HIGH,
  RISK_MEDIUM,
  RISK_REVIEW,
  RISK_TAKE_DOWN,
} from "@/lib/campaign-analytics/risk-levels";
import type {
  RiskRow,
  RiskSignal,
  RiskSuggestion,
} from "@/types/campaign-analytics-types";

const suggestionFor = (score: number): RiskSuggestion =>
  score >= RISK_TAKE_DOWN
    ? "take-down"
    : score >= RISK_HIGH
      ? "freeze"
      : score >= RISK_REVIEW
        ? "review"
        : "watch";

const nameTokens = (value: string | null | undefined) =>
  new Set(
    (value ?? "")
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((token) => token.length > 2),
  );

export function scoreCampaigns(
  {
    causes,
    donors,
    approvedKyc,
    rejectedReceipts,
    pastRemovals,
    audits,
  }: Awaited<ReturnType<typeof loadRiskInputs>>,
  { imageById, storyById }: ReturnType<typeof findTwins>,
) {
  const donorsById = new Map(donors.map((row) => [row.id, row]));
  const kycUsers = new Set(approvedKyc.map((row) => row.user_id));
  const receiptsById = new Map(
    rejectedReceipts.map((row) => [row.cause_id, row._count._all]),
  );
  const removalsByUser = new Map(
    pastRemovals.map((row) => [row.userId, row._count._all]),
  );
  const cleared = new Set(audits.map((row) => row.target_id));

  const rows = causes.flatMap((cause): RiskRow[] => {
    if (cleared.has(cause.id)) return [];
    const goal = Number(cause.goal);
    const launched = (
      cause.start_date ??
      cause.createdAt ??
      new Date()
    ).getTime();
    const money = donorsById.get(cause.id);
    const donorCount = money?.donors ?? 0;
    const creatorTotal = money?.own ?? 0;
    const firstTwoDays = money?.early ?? 0;
    const topShare = money && money.total > 0 ? money.top / money.total : 0;

    const accountAgeDays = Math.floor(
      (launched - cause.user.createdAt.getTime()) / DAY_MS,
    );
    const fullName = ownerName(cause.user);
    const accountTokens = nameTokens(cause.user.accountName);
    const nameShared = [...nameTokens(fullName)].some((token) =>
      accountTokens.has(token),
    );

    const candidates = riskSignals({
      isBlocked: Boolean(cause.user.isBlocked),
      accountName: cause.user.accountName,
      fullName,
      nameShared,
      goal,
      accountAgeDays,
      donorCount,
      topShare,
      creatorTotal,
      firstTwoDays,
      imageTwin: imageById.get(cause.id),
      storyTwin: storyById.get(cause.id),
      removals: removalsByUser.get(cause.userId) ?? 0,
      rejectedReceipts: receiptsById.get(cause.id) ?? 0,
      hasKyc: kycUsers.has(cause.userId),
    });
    const signals = candidates
      .filter((signal): signal is RiskSignal => Boolean(signal))
      .sort((a, b) => b.weight - a.weight);
    const score = Math.min(
      100,
      signals.reduce((totalScore, signal) => totalScore + signal.weight, 0),
    );
    if (score < RISK_MEDIUM) return [];

    return [
      {
        id: cause.id,
        title: cause.title,
        owner: fullName,
        score,
        suggestion: suggestionFor(score),
        signals,
        raised: Number(cause.raised ?? 0),
        donors: donorCount,
        frozen: cause.compliance_paused,
        frozenAt: cause.compliance_paused_at?.toISOString() ?? null,
      },
    ];
  });

  return rows.sort((a, b) => b.score - a.score);
}
