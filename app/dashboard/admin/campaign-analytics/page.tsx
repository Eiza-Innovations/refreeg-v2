import { Suspense } from "react";
import { CampaignOverviewClient } from "./CampaignOverviewClient";
import { CampaignOverviewSkeleton } from "@/components/admin/campaign-analytics/CampaignOverviewSkeleton";

export const metadata = { title: "Campaign analytics" };

export default function Page() {
  return (
    <Suspense fallback={<CampaignOverviewSkeleton />}>
      <CampaignOverviewClient />
    </Suspense>
  );
}
