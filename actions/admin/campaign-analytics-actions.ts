"use server";

import { getDropOffData } from "@/lib/campaign-analytics/drop-off";
import { fraudRiskPage, velocityPage } from "@/lib/campaign-analytics/paging";
import { getFraudRiskData } from "@/lib/campaign-analytics/fraud-risk";
import { getCampaignOverviewData } from "@/lib/campaign-analytics/overview";
import { RISK_HIGH } from "@/lib/campaign-analytics/risk-levels";
import { runReport } from "@/lib/campaign-analytics/run-report";
import { getVelocityData } from "@/lib/campaign-analytics/velocity-report";
import {
  reportPageSchema,
  velocityQuerySchema,
  type VelocityQuery,
} from "@/lib/schemas/campaign-analytics.schema";
import type { AnalyticsPeriod } from "@/types/campaign-analytics-types";

export async function getCampaignOverview(period: AnalyticsPeriod) {
  return runReport("Campaign analytics", period, async () => {
    const [overview, risk] = await Promise.all([
      getCampaignOverviewData(period),
      getFraudRiskData(),
    ]);
    return {
      ...overview,
      highRiskCount: risk.rows.filter((row) => row.score >= RISK_HIGH).length,
    };
  });
}

export async function getFundingVelocity(
  period: AnalyticsPeriod,
  query: VelocityQuery,
) {
  return runReport("Funding velocity", period, async () =>
    velocityPage(
      await getVelocityData(period),
      velocityQuerySchema.parse(query),
    ),
  );
}

export async function getCampaignDropOff(period: AnalyticsPeriod) {
  return runReport("Campaign analytics", period, () => getDropOffData(period));
}

export async function getFraudRisk(page: number | null) {
  return runReport("Fraud risk", null, async () =>
    fraudRiskPage(await getFraudRiskData(), reportPageSchema.parse(page)),
  );
}
