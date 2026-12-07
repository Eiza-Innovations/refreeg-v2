import { unstable_cache } from "next/cache";
import { loadRiskInputs } from "@/lib/campaign-analytics/fraud-risk-data";
import { scoreCampaigns } from "@/lib/campaign-analytics/fraud-risk-score";
import { findTwins } from "@/lib/campaign-analytics/fraud-risk-twins";
import { countConfirmedFraud } from "@/lib/campaign-analytics/risk-levels";
import { CAMPAIGN_ANALYTICS_TAG } from "@/lib/campaign-analytics/shared";
import type { FraudRiskReport } from "@/types/campaign-analytics-types";

async function loadFraudRisk(): Promise<FraudRiskReport> {
  const inputs = await loadRiskInputs();
  return {
    rows: scoreCampaigns(inputs, findTwins(inputs)),
    scored: inputs.causes.length,
    confirmedThisMonth: countConfirmedFraud(inputs.takenDownAudits),
  };
}

/** Callers authorise first; see the campaign analytics actions. */
export const getFraudRiskData = unstable_cache(
  loadFraudRisk,
  ["campaign-analytics-fraud-risk"],
  { revalidate: 3600, tags: [CAMPAIGN_ANALYTICS_TAG] },
);
